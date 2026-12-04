import type { ChangePasswordInput, LoginInput, RegisterInput } from '@moneywise/shared';
import type { CookieOptions, Request, RequestHandler, Response } from 'express';
import { env } from '../../config/env';
import { userIdOf } from '../../middleware/requireAuth';
import * as service from './service';

export const REFRESH_COOKIE = 'mw_refresh';

const cookieBase: CookieOptions = {
  httpOnly: true,
  secure: env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/api/v1/auth',
};

function setRefreshCookie(res: Response, token: string): void {
  res.cookie(REFRESH_COOKIE, token, {
    ...cookieBase,
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: Response): void {
  res.clearCookie(REFRESH_COOKIE, cookieBase);
}

function refreshCookieOf(req: Request): string | undefined {
  const value: unknown = req.cookies?.[REFRESH_COOKIE];
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

export const register: RequestHandler = async (req, res, next) => {
  try {
    const { accessToken, refreshToken, user } = await service.register(req.body as RegisterInput);
    setRefreshCookie(res, refreshToken);
    res.status(201).json({ accessToken, user });
  } catch (err) {
    next(err);
  }
};

export const login: RequestHandler = async (req, res, next) => {
  try {
    const { accessToken, refreshToken, user } = await service.login(req.body as LoginInput);
    setRefreshCookie(res, refreshToken);
    res.status(200).json({ accessToken, user });
  } catch (err) {
    next(err);
  }
};

export const refresh: RequestHandler = async (req, res, next) => {
  try {
    const { accessToken, refreshToken, user } = await service.refresh(refreshCookieOf(req));
    setRefreshCookie(res, refreshToken);
    res.status(200).json({ accessToken, user });
  } catch (err) {
    clearRefreshCookie(res);
    next(err);
  }
};

export const logout: RequestHandler = async (req, res, next) => {
  try {
    await service.logout(userIdOf(req), refreshCookieOf(req));
    clearRefreshCookie(res);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};

export const me: RequestHandler = async (req, res, next) => {
  try {
    res.json(await service.me(userIdOf(req)));
  } catch (err) {
    next(err);
  }
};

export const changePassword: RequestHandler = async (req, res, next) => {
  try {
    const { currentPassword, newPassword } = req.body as ChangePasswordInput;
    await service.changePassword(userIdOf(req), currentPassword, newPassword, refreshCookieOf(req));
    res.status(204).end();
  } catch (err) {
    next(err);
  }
};
