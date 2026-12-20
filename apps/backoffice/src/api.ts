/** Calls to the cloud API (same origin, /v1). Errors arrive as problem+json (doc 09). */
export type Problem = {
  status: number;
  code: string;
  title: string;
  detail?: string;
  errors?: { path: string; message: string }[];
};

export class ApiProblem extends Error {
  constructor(readonly problem: Problem) {
    super(problem.detail ?? problem.title);
  }
  get code(): string {
    return this.problem.code;
  }
  /** The sentence to show: the detail when there is one, else the title. */
  override get message(): string {
    return this.problem.detail ?? this.problem.title;
  }
}

export async function api<T>(
  method: 'GET' | 'POST' | 'PUT',
  path: string,
  body?: unknown,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/v1${path}`, {
      method,
      credentials: 'same-origin',
      headers: method === 'GET' ? {} : { 'content-type': 'application/json' },
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
  } catch {
    throw new ApiProblem({
      status: 0,
      code: 'NETWORK',
      title: 'Can’t reach the server. Check the connection and try again.',
    });
  }
  const text = await res.text();
  const data: unknown = text ? JSON.parse(text) : undefined;
  if (!res.ok) {
    const p = (data ?? {}) as Partial<Problem>;
    throw new ApiProblem({
      status: res.status,
      code: p.code ?? 'UNKNOWN',
      title: p.title ?? 'Something went wrong',
      detail: p.detail,
      errors: p.errors,
    });
  }
  return data as T;
}

/** First message for a field from a VALIDATION_FAILED problem. */
export function fieldError(err: unknown, path: string): string | undefined {
  return err instanceof ApiProblem
    ? err.problem.errors?.find((e) => e.path === path)?.message
    : undefined;
}
