import { NextResponse } from 'next/server';

export class OutpatientError extends Error {
  constructor(message: string, public status = 409) { super(message); }
}

export function outpatientErrorResponse(error: unknown) {
  if (error instanceof OutpatientError) return NextResponse.json({ error: error.message }, { status: error.status });
  throw error;
}
