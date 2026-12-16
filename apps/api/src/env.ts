import type { User } from '@wayfare/shared';

/** Hono environment shared by every router. `user` is set by requireAuth. */
export type AppEnv = {
  Variables: {
    user: User;
  };
};
