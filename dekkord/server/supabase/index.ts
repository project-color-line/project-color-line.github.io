// Kjører på Supabase som funksjonen «spill». Koden hentes fra ett bestemt lag i GitHub, så den aldri endrer seg av seg selv.
import { createHandler } from 'https://raw.githubusercontent.com/project-color-line/project-color-line.github.io/652f049bedd273f6c681adbb046342f7f33fe9de/dekkord/server/supabase/lager.js';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void };
Deno.serve(createHandler((navn: string) => Deno.env.get(navn) ?? '', { wait: (p: Promise<unknown>) => EdgeRuntime.waitUntil(p) }));
