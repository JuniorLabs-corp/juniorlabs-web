/**
 * POST /api/brief: recibe el brief de /proyectos, filtra bots y lo manda por correo con Resend.
 * Variables en Cloudflare Pages (Settings → Variables and Secrets):
 *   RESEND_API_KEY (secret) · TURNSTILE_SECRET_KEY (secret) · BRIEF_TO · BRIEF_FROM
 */
import { buildEmail, emailIssue, type BriefAnswers } from '../../src/content/brief';

interface Env {
	RESEND_API_KEY: string;
	TURNSTILE_SECRET_KEY: string;
	BRIEF_TO: string;
	BRIEF_FROM: string;
}

const MAX_BYTES = 20_000;
const LIMITS = { correo: 254, idea: 2000, tipoDetalle: 200, etapa: 60, plazo: 120, detalles: 1500 } as const;

const json = (status: number, body: Record<string, unknown>) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
	});

// Quita caracteres de control (conserva saltos de línea en los campos largos) y recorta al máximo del campo
const text = (value: unknown, max: number, multiline = false) =>
	typeof value === 'string'
		? value
				.replace(multiline ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g, ' ')
				.trim()
				.slice(0, max)
		: '';

export async function onRequestPost({ request, env }: { request: Request; env: Env }): Promise<Response> {
	if (request.headers.get('Origin') !== new URL(request.url).origin) return json(403, { error: 'origin' });

	const raw = await request.text();
	if (raw.length > MAX_BYTES) return json(413, { error: 'size' });

	let data: Record<string, unknown>;
	try {
		const parsed: unknown = JSON.parse(raw);
		if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error();
		data = parsed as Record<string, unknown>;
	} catch {
		return json(400, { error: 'json' });
	}

	// Trampa para bots: una persona nunca ve este campo. Se responde 200 para no darles pistas
	if (text(data.sitio_web, 200)) return json(200, { ok: true });

	const answers: BriefAnswers = {
		correo: text(data.correo, LIMITS.correo),
		idea: text(data.idea, LIMITS.idea, true),
		tipos: Array.isArray(data.tipos) ? data.tipos.slice(0, 8).map((t) => text(t, 60)).filter(Boolean) : [],
		tipoDetalle: text(data.tipoDetalle, LIMITS.tipoDetalle),
		etapa: text(data.etapa, LIMITS.etapa),
		plazo: text(data.plazo, LIMITS.plazo),
		detalles: text(data.detalles, LIMITS.detalles, true),
	};
	if (emailIssue(answers.correo) || !answers.idea || data.consentimiento !== true) return json(422, { error: 'fields' });

	try {
		const check = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				secret: env.TURNSTILE_SECRET_KEY,
				response: text(data.token, 2048),
				remoteip: request.headers.get('CF-Connecting-IP') ?? undefined,
			}),
		});
		const result = (await check.json()) as { success?: boolean };
		if (!result.success) return json(403, { error: 'captcha' });

		const { subject, body } = buildEmail(answers);
		const sent = await fetch('https://api.resend.com/emails', {
			method: 'POST',
			headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
			body: JSON.stringify({
				from: env.BRIEF_FROM,
				to: [env.BRIEF_TO],
				reply_to: answers.correo,
				subject,
				text: `${body}\n\nAceptó el aviso de privacidad: ${new Date().toISOString()}`,
			}),
		});
		if (!sent.ok) {
			// Solo el estado: nunca datos personales en los registros
			console.error('brief: Resend respondió', sent.status);
			return json(502, { error: 'send' });
		}
		return json(200, { ok: true });
	} catch {
		console.error('brief: falló la conexión con Turnstile o Resend');
		return json(502, { error: 'send' });
	}
}
