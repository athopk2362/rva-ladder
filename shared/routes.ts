import { z } from 'zod';
import { insertProfileSchema, insertMatchSchema, insertAvailabilitySchema, profiles, matches, availabilities, users } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  profiles: {
    list: {
      method: 'GET' as const,
      path: '/api/profiles',
      responses: {
        200: z.array(z.custom<any>()), // Returns UserWithProfile[]
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/profiles/:id',
      responses: {
        200: z.custom<any>(), // Returns UserWithProfile
        404: errorSchemas.notFound,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/profiles/me',
      input: insertProfileSchema.partial(),
      responses: {
        200: z.custom<typeof profiles.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    create: { // For initial profile creation
        method: 'POST' as const,
        path: '/api/profiles',
        input: insertProfileSchema,
        responses: {
            201: z.custom<typeof profiles.$inferSelect>(),
            400: errorSchemas.validation
        }
    }
  },
  matches: {
    list: {
      method: 'GET' as const,
      path: '/api/matches',
      input: z.object({
        userId: z.string().optional(),
        status: z.enum(['pending', 'scheduled', 'completed', 'forfeit', 'cancelled']).optional(),
      }).optional(),
      responses: {
        200: z.array(z.custom<any>()), // Returns MatchWithPlayers[]
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/matches',
      input: insertMatchSchema.pick({
        player2Id: true,
        date: true,
        location: true,
        notes: true
      }),
      responses: {
        201: z.custom<typeof matches.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: 'PUT' as const,
      path: '/api/matches/:id',
      input: z.object({
        score: z.custom<any>(), // JSON type for score
        winnerId: z.string(),
        status: z.enum(['completed', 'forfeit']),
      }),
      responses: {
        200: z.custom<typeof matches.$inferSelect>(),
        400: errorSchemas.validation,
        404: errorSchemas.notFound,
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/matches/:id',
      responses: {
        200: z.custom<any>(),
        404: errorSchemas.notFound,
      }
    }
  },
  availability: {
    list: {
      method: 'GET' as const,
      path: '/api/availability',
      input: z.object({
        userId: z.string().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
      }).optional(),
      responses: {
        200: z.array(z.custom<typeof availabilities.$inferSelect>()),
      },
    },
    create: {
      method: 'POST' as const,
      path: '/api/availability',
      input: insertAvailabilitySchema,
      responses: {
        201: z.custom<typeof availabilities.$inferSelect>(),
        400: errorSchemas.validation,
      },
    },
    delete: {
        method: 'DELETE' as const,
        path: '/api/availability/:id',
        responses: {
            204: z.void(),
            404: errorSchemas.notFound
        }
    }
  },
  ladder: { // Special endpoint for calculated ladder
      list: {
          method: 'GET' as const,
          path: '/api/ladder',
          responses: {
              200: z.array(z.custom<any>()) // Ordered list of players with rank
          }
      }
  }
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}
