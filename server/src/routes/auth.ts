import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { User } from '../models/User.js';
import { UserPreferences } from '../models/UserPreferences.js';
import { AppSetting } from '../models/AppSetting.js';
import { env } from '../config/env.js';
import { hashPassword, signSessionToken, verifyPassword, verifySessionToken } from '../services/AuthService.js';
import { extractAuthUser, requireAuth } from '../middleware/auth.js';

const loginSchema = z.object({
  username: z.string().min(1).max(120),
  password: z.string().min(1).max(200),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().min(8).max(200),
});

export async function getGoogleSsoConfig(): Promise<{
  clientId: string;
  clientSecret: string;
}> {
  const setting = await AppSetting.findOne({ key: 'google_sso' }).lean();
  const val = (setting?.value || {}) as { clientId?: string; clientSecret?: string };
  return {
    clientId: (val.clientId || env.googleClientId || '').trim(),
    clientSecret: (val.clientSecret || env.googleClientSecret || '').trim(),
  };
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.get('/api/auth/sso-status', async () => {
    const cfg = await getGoogleSsoConfig();
    return {
      googleEnabled: Boolean(cfg.clientId && cfg.clientSecret),
      callbackUrl: `${env.publicOrigin}/api/auth/google/callback`,
    };
  });

  app.get('/api/auth/google', async (request, reply) => {
    const cfg = await getGoogleSsoConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      return reply.status(503).send({
        error: 'Google SSO is not configured yet. Configure it in Studio Admin.',
      });
    }

    const state = crypto.randomBytes(24).toString('hex');
    const platform = (request.query as { platform?: string }).platform;
    const isHttps =
      request.headers['x-forwarded-proto'] === 'https' || env.publicOrigin.startsWith('https://');

    reply.setCookie('sw_oauth_state', state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProd && isHttps,
      path: '/',
      maxAge: 600,
    });

    if (platform === 'android') {
      reply.setCookie('sw_oauth_platform', 'android', {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.isProd && isHttps,
        path: '/',
        maxAge: 600,
      });
    }

    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: `${env.publicOrigin}/api/auth/google/callback`,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });

    return reply.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  app.get('/api/auth/google/callback', async (request, reply) => {
    const { code, state, error } = request.query as {
      code?: string;
      state?: string;
      error?: string;
    };
    const expectedState = request.cookies?.sw_oauth_state;
    const oauthPlatform = request.cookies?.sw_oauth_platform;
    reply.clearCookie('sw_oauth_state', { path: '/' });
    reply.clearCookie('sw_oauth_platform', { path: '/' });

    if (error || !code || !state || !expectedState || state !== expectedState) {
      return reply.redirect('/?sso=error');
    }

    const cfg = await getGoogleSsoConfig();
    if (!cfg.clientId || !cfg.clientSecret) {
      return reply.redirect('/?sso=unconfigured');
    }

    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: cfg.clientId,
        client_secret: cfg.clientSecret,
        redirect_uri: `${env.publicOrigin}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    });

    if (!tokenRes.ok) {
      return reply.redirect('/?sso=token_failed');
    }

    const tokenData = (await tokenRes.json()) as { access_token?: string };
    if (!tokenData.access_token) {
      return reply.redirect('/?sso=token_missing');
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    if (!profileRes.ok) {
      return reply.redirect('/?sso=profile_failed');
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
      picture?: string;
    };

    if (!profile.sub || !profile.email || profile.email_verified === false) {
      return reply.redirect('/?sso=invalid_profile');
    }

    const email = profile.email.trim().toLowerCase();
    let user = await User.findOne({ $or: [{ googleId: profile.sub }, { email }] });

    if (!user) {
      const baseUsername = email.split('@')[0].replace(/[^a-z0-9._-]/g, '').slice(0, 24) || 'user';
      const uniqueUsername = `${baseUsername}_${crypto.randomBytes(3).toString('hex')}`;
      user = await User.create({
        username: uniqueUsername,
        email,
        passwordHash: hashPassword(crypto.randomBytes(24).toString('hex')),
        role: email === env.adminEmail ? 'admin' : 'user',
        displayName: profile.name || baseUsername,
        googleId: profile.sub,
        avatar: profile.picture,
        lastLoginAt: new Date(),
        lastActiveAt: new Date(),
      });
    } else {
      user.googleId = profile.sub;
      user.displayName = profile.name || user.displayName;
      if (profile.picture) user.avatar = profile.picture;
      user.lastLoginAt = new Date();
      user.lastActiveAt = new Date();
      await user.save();
    }

    await UserPreferences.updateOne(
      { userId: user._id },
      { $setOnInsert: { userId: user._id } },
      { upsert: true }
    );

    const token = signSessionToken({
      userId: String(user._id),
      username: user.username,
      role: user.role,
    });

    const isHttps =
      request.headers['x-forwarded-proto'] === 'https' || env.publicOrigin.startsWith('https://');

    reply.setCookie(env.cookieName, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProd && isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 14,
    });

    if (oauthPlatform === 'android') {
      return reply.redirect(`in.stillworks.play://auth?token=${encodeURIComponent(token)}`);
    }

    return reply.redirect('/');
  });

  app.post('/api/auth/app-session', async (request, reply) => {
    const body = request.body as { token?: string } | undefined;
    if (!body?.token) {
      return reply.status(400).send({ error: 'Token is required' });
    }
    const payload = verifySessionToken(body.token);
    if (!payload) {
      return reply.status(401).send({ error: 'Invalid or expired session token' });
    }
    const isHttps =
      request.headers['x-forwarded-proto'] === 'https' || env.publicOrigin.startsWith('https://');
    reply.setCookie(env.cookieName, body.token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProd && isHttps,
      path: '/',
      maxAge: 60 * 60 * 24 * 14,
    });
    return { ok: true };
  });

  app.post(
    '/api/auth/login',
    {
      config: {
        rateLimit: { max: 15, timeWindow: '1 minute' },
      },
    },
    async (request, reply) => {
      const parsed = loginSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({ error: 'Username and password are required' });
      }
      const identifier = parsed.data.username.trim().toLowerCase();
      const user = await User.findOne({
        $or: [{ username: identifier }, { email: identifier }],
      });
      if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
        return reply.status(401).send({ error: 'Invalid credentials' });
      }

      user.lastLoginAt = new Date();
      user.lastActiveAt = new Date();
      await user.save();

      await UserPreferences.updateOne(
        { userId: user._id },
        { $setOnInsert: { userId: user._id } },
        { upsert: true }
      );

      const token = signSessionToken({
        userId: String(user._id),
        username: user.username,
        role: user.role,
      });

      const isHttps =
        request.headers['x-forwarded-proto'] === 'https' || env.publicOrigin.startsWith('https://');

      reply.setCookie(env.cookieName, token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: env.isProd && isHttps,
        path: '/',
        maxAge: 60 * 60 * 24 * 14,
      });

      return {
        user: {
          id: String(user._id),
          username: user.username,
          email: user.email,
          role: user.role,
          displayName: user.displayName,
          avatar: user.avatar,
        },
      };
    }
  );

  app.post('/api/auth/logout', async (_request, reply) => {
    reply.clearCookie(env.cookieName, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', async (request, reply) => {
    const session = extractAuthUser(request);
    if (!session) {
      return reply.status(401).send({ error: 'Not authenticated' });
    }
    const user = await User.findById(session.userId).select('-passwordHash');
    if (!user) {
      return reply.status(401).send({ error: 'User not found' });
    }
    return {
      user: {
        id: String(user._id),
        username: user.username,
        email: user.email,
        role: user.role,
        displayName: user.displayName,
        avatar: user.avatar,
        lastLoginAt: user.lastLoginAt,
      },
    };
  });

  app.put('/api/auth/password', { preHandler: [requireAuth] }, async (request, reply) => {
    const parsed = changePasswordSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .status(400)
        .send({ error: 'New password must be at least 8 characters long' });
    }
    const user = await User.findById(request.authUser!.userId);
    if (!user || !verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
      return reply.status(400).send({ error: 'Current password is incorrect' });
    }
    user.passwordHash = hashPassword(parsed.data.newPassword);
    await user.save();
    return { ok: true };
  });
}
