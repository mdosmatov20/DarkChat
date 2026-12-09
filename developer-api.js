'use strict';
const { randomBytes, createHash } = require('node:crypto');
const { db, now } = require('./db');
const { getLocalConfig, isAiOwner } = require('./ai-config');
const { callProvider, OllamaError } = require('./ai');

const listing = db.prepare('SELECT id,label,prefix,created FROM developer_api_keys WHERE user_id=? ORDER BY id DESC');
const insert = db.prepare('INSERT INTO developer_api_keys(user_id,label,secret_hash,prefix,created) VALUES(?,?,?,?,?)');
const remove = db.prepare('DELETE FROM developer_api_keys WHERE user_id=? AND id=?');
const byHash = db.prepare('SELECT id,user_id FROM developer_api_keys WHERE secret_hash=?');
const exists = db.prepare('SELECT 1 FROM developer_api_keys WHERE id=? AND user_id=?');
const hash = (key) => createHash('sha256').update(key).digest('hex');
const MAX_KEYS = 10;
const MAX_INPUT = 12000;
const SYSTEM = 'You are DarkAI. Reply in the language used by the person unless asked otherwise. Keep responses appropriate for teenagers. Avoid dangerous or exploitative instructions. You cannot access private DarkChat messages or take actions.';

function createDeveloperApi({ HttpError, json, readJson, cleanLine, limited, clientIp }) {
  const running = new Set();

  async function manage(req, res, url, user) {
    if (!isAiOwner(user)) throw new HttpError(403, 'Only the AI owner can change this setting');
    const match = /^\/api\/ai\/keys\/(\d+)$/.exec(url.pathname);
    if (match && req.method === 'DELETE') {
      if (!remove.run(user.id, Number(match[1])).changes) throw new HttpError(404, 'API key not found.');
      return json(res, 200, { ok: true });
    }
    if (!match && req.method === 'GET') {
      return json(res, 200, { keys: listing.all(user.id), enabled: Boolean(getLocalConfig(user)) });
    }
    if (!match && req.method === 'POST') {
      const body = await readJson(req);
      if (!isAiOwner(user)) throw new HttpError(403, 'Only the AI owner can change this setting');
      if (listing.all(user.id).length >= MAX_KEYS) throw new HttpError(409, 'You can create up to 10 API keys.');
      const label = typeof body.label === 'string' ? cleanLine(body.label, 50) : '';
      if (!label) throw new HttpError(400, 'Enter a name for the API key.');
      const token = 'dc_' + randomBytes(32).toString('base64url');
      const prefix = token.slice(0, 10);
      const created = now();
      const id = Number(insert.run(user.id, label, hash(token), prefix, created).lastInsertRowid);
      return json(res, 201, { key: token, entry: { id, label, prefix, created } });
    }
    throw new HttpError(405, 'Method not allowed');
  }

  function fail(res, status, message, code) {
    if (status === 401) res.setHeader('WWW-Authenticate', 'Bearer realm="DarkChat"');
    return json(res, status, { error: { message, type: status >= 500 ? 'server_error' : 'invalid_request_error', code } });
  }

  async function external(req, res, url) {
    const token = /^Bearer (dc_[A-Za-z0-9_-]{43})$/i.exec(req.headers.authorization || '')?.[1];
    const key = token && byHash.get(hash(token));
    if (!key || !isAiOwner({ id: key.user_id })) {
      if (limited('developer-failed:' + clientIp(req), 25, 60_000)) return fail(res, 429, 'Try again later.', 'rate_limit_exceeded');
      return fail(res, 401, 'Use a valid DarkChat API key.', 'invalid_api_key');
    }
    if (limited('developer-request:' + key.id, 20, 60_000)) return fail(res, 429, 'Try again later.', 'rate_limit_exceeded');
    const models = url.pathname === '/v1/models';
    const chat = url.pathname === '/v1/chat/completions';
    if (!models && !chat) return fail(res, 404, 'Endpoint not found.', 'not_found');
    if (models && req.method !== 'GET' || chat && req.method !== 'POST') {
      res.setHeader('Allow', models ? 'GET' : 'POST');
      return fail(res, 405, 'Method not allowed.', 'method_not_allowed');
    }
    const config = getLocalConfig({ id: key.user_id });
    if (!config) return fail(res, 503, 'The DarkChat owner must select Ollama in DarkAI settings.', 'ollama_required');
    if (models) return json(res, 200, { object: 'list', data: [{ id: config.model, object: 'model', created: 0, owned_by: 'darkchat' }] });
    if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) {
      return fail(res, 415, 'Send a JSON request.', 'invalid_content_type');
    }
    let acquired = false;
    try {
      if (Number(req.headers['content-length']) > 64 * 1024) {
        req.resume();
        return fail(res, 413, 'Request too large.', 'request_too_large');
      }
      const body = await readJson(req, 64 * 1024);
      if (body?.stream === true) return fail(res, 400, 'Set stream to false.', 'stream_not_supported');
      if (body?.tools !== undefined || body?.n !== undefined && body.n !== 1) {
        return fail(res, 400, 'Only one text response is supported. Omit tools.', 'unsupported_parameter');
      }
      if (body?.model !== config.model) return fail(res, 404, 'Use the model returned by /v1/models.', 'model_not_found');
      const turns = body?.messages;
      if (!Array.isArray(turns) || !turns.length || turns.length > 24
          || !turns.some((message) => message?.role === 'user')
          || turns.some((message) => !['system', 'developer', 'user', 'assistant'].includes(message?.role)
              || typeof message.content !== 'string' || !message.content.trim())
          || turns.reduce((size, message) => size + message.content.length, 0) > MAX_INPUT) {
        return fail(res, 400, 'Send 1–24 text messages, including a user message, up to 12,000 characters total.', 'invalid_messages');
      }
      const maxTokens = body.max_completion_tokens ?? body.max_tokens ?? 1024;
      if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 1024) {
        return fail(res, 400, 'max_tokens must be between 1 and 1024.', 'invalid_max_tokens');
      }
      const messages = turns.map(({ role, content }) => ({
        role: role === 'system' || role === 'developer' ? 'user' : role,
        content,
      }));
      if (!exists.get(key.id, key.user_id) || !isAiOwner({ id: key.user_id })) return fail(res, 401, 'This key was revoked.', 'invalid_api_key');
      if (running.size >= 2 || running.has(key.id)) return fail(res, 429, 'The model is busy. Try again shortly.', 'rate_limit_exceeded');
      running.add(key.id);
      acquired = true;
      const result = await callProvider(config, SYSTEM, messages, { maxTokens, details: true });
      if (!exists.get(key.id, key.user_id) || !isAiOwner({ id: key.user_id })) return fail(res, 401, 'This key was revoked.', 'invalid_api_key');
      if (!result.content) return fail(res, 502, 'The model returned no answer.', 'empty_response');
      return json(res, 200, {
        id: 'chatcmpl-' + randomBytes(12).toString('hex'), object: 'chat.completion',
        created: Math.floor(now() / 1000), model: config.model,
        choices: [{ index: 0, message: { role: 'assistant', content: result.content }, finish_reason: result.finishReason }],
        ...(result.usage ? { usage: result.usage } : {}),
      });
    } catch (error) {
      if (error instanceof HttpError) return fail(res, error.status, error.message, 'invalid_request');
      if (error instanceof OllamaError) return fail(res, error.status, error.message, 'ollama_error');
      return fail(res, 502, 'DarkAI could not answer right now.', 'model_error');
    } finally { if (acquired) running.delete(key.id); }
  }

  return { manage, external };
}

module.exports = { createDeveloperApi };
