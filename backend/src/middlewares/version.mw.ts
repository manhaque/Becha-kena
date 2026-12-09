import type { NextFunction, Request, Response } from 'express';
import { getAppConfig } from '../config/appConfig.js';
import { Errors } from '../domain/errors/AppError.js';

function compareSemver(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export async function versionMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  res.setHeader('X-API-Version', '1');
  const clientVersion = req.header('x-app-version');
  if (!clientVersion) {
    next();
    return;
  }

  try {
    const cfg = await getAppConfig();
    if (compareSemver(clientVersion, cfg.min_supported_app_version) < 0) {
      next(Errors.unsupportedAppVersion());
      return;
    }

    if (cfg.deprecated_versions.includes(clientVersion)) {
      res.setHeader('Deprecation', 'true');
      if (cfg.sunset_date) {
        res.setHeader('Sunset', cfg.sunset_date);
      }
      res.setHeader('Link', '<https://bechakena.com/update>; rel="deprecation"');
    }
    next();
  } catch (err) {
    next(err);
  }
}
