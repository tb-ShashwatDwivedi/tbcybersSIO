import * as authorizationService from '../services/authorization.service.js';
import { sendSuccess } from '../lib/http-response.js';

export async function evaluate(req, res) {
  const data = await authorizationService.authorize(req, req.body);
  return sendSuccess(res, data);
}
