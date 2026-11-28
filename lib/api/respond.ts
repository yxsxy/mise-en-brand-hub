// Feature: API responses. Small helpers so every route answers the same way.
import { NextResponse } from "next/server";
import { messageOf } from "../http";

export const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export const fail = (err: unknown, status = 500) => json({ ok: false, error: messageOf(err) }, status);
