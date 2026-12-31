/*
Fōrmulæ AI connections manager.
Copyright (C) 2015-2026 Laurence R. Ugalde

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

"use strict";

Formulae.AI = Formulae.AI || {};

// Escape HTML for safe insertion into innerHTML
Formulae.AI._esc = s => String(s)
	.replace(/&/g, "&amp;")
	.replace(/</g, "&lt;")
	.replace(/>/g, "&gt;")
	.replace(/"/g, "&quot;");

// Media expression tags whose Value/Format attributes contain binary data
Formulae.AI.MEDIA_TAGS = new Set(["Graphics.RasterGraphics", "Audio.WaveformAudio"]);

// localStorage keys
const AI_CONNECTIONS_KEY    = "aiConnections";
const AI_ACTIVE_ID_KEY      = "aiActiveConnectionId";
const AI_IMAGE_ID_KEY       = "aiImageConnection";
const AI_SPEECH_ID_KEY      = "aiSpeechConnection";
const AI_DEBUG_INFO_KEY     = "aiDebugInfo";

// "Development/debug info" option, off by default: when on, new answers also
// record the model's reasoning and the token usage (output provenance)
Formulae.AI.isDebugInfo = function() {
	try {
		return window.localStorage.getItem(AI_DEBUG_INFO_KEY) === "1";
	}
	catch (e) {
		return false;
	}
};

Formulae.AI.setDebugInfo = function(value) {
	if (value) window.localStorage.setItem(AI_DEBUG_INFO_KEY, "1");
	else       window.localStorage.removeItem(AI_DEBUG_INFO_KEY);
};

// In-memory state
Formulae.AI.connections         = [];
Formulae.AI.activeConnectionId  = null;   // the Main connection; null: the demo connection
// The Images connection: who draws the images the answer describes but does not
// attach (gen-N placeholders). "main": the Main connection, if it can draw;
// "none": nobody (the "[image: …]" text); otherwise a connection id.
// Global, not per Main connection (wip/composite connections/).
Formulae.AI.imageConnectionId   = "main";
// The Speech connection: who speaks the speech placeholders (Kind="speech").
// "none" (the "[speech: …]" text) or a connection id; no "main": no main
// model speaks through this path.
Formulae.AI.speechConnectionId  = "none";
Formulae.AI._primerText         = null;
Formulae.AI._sessionStarted     = false;

Formulae.AI._load = function() {
	try {
		let raw = window.localStorage.getItem(AI_CONNECTIONS_KEY);
		Formulae.AI.connections = raw ? JSON.parse(raw) : [];
	}
	catch (e) {
		Formulae.AI.connections = [];
	}
	Formulae.AI.activeConnectionId = window.localStorage.getItem(AI_ACTIVE_ID_KEY) || null;
	// absent (settings saved before the Images role existed): today's behaviour
	Formulae.AI.imageConnectionId = window.localStorage.getItem(AI_IMAGE_ID_KEY) || "main";
	Formulae.AI.speechConnectionId = window.localStorage.getItem(AI_SPEECH_ID_KEY) || "none";
	Formulae.AI._checkRoles();
};

Formulae.AI._save = function() {
	window.localStorage.setItem(AI_CONNECTIONS_KEY, JSON.stringify(Formulae.AI.connections));
	if (Formulae.AI.activeConnectionId !== null) {
		window.localStorage.setItem(AI_ACTIVE_ID_KEY, Formulae.AI.activeConnectionId);
	}
	else {
		window.localStorage.removeItem(AI_ACTIVE_ID_KEY);
	}
	window.localStorage.setItem(AI_IMAGE_ID_KEY, Formulae.AI.imageConnectionId);
	window.localStorage.setItem(AI_SPEECH_ID_KEY, Formulae.AI.speechConnectionId);
};

// ─── Roles ─────────────────────────────────────────────────────────────────
//
// A connection plays a role only if it can: Main needs a connection that writes
// the answer (provider.canAnswer, missing means yes: a connection whose Output
// has no Text cannot), Images one that draws images, Speech one that speaks
// (provider.canGenerateMedia, kinds "image" and "speech").

Formulae.AI._providerOf = conn => Formulae.AI.providers?.find(p => p.getProviderName() === conn.providerName) ?? null;

Formulae.AI.canBeMain = function(conn) {
	let provider = Formulae.AI._providerOf(conn);
	return !!provider && (typeof provider.canAnswer !== "function" || provider.canAnswer(conn.parameters));
};

Formulae.AI._canGenerate = (provider, conn, kind) =>
	!!provider && typeof provider.canGenerateMedia === "function" && typeof provider.onGenerateMedia === "function"
		&& provider.canGenerateMedia(conn.parameters, kind);

Formulae.AI.canDrawImages = conn => Formulae.AI._canGenerate(Formulae.AI._providerOf(conn), conn, "image");
Formulae.AI.canSpeak      = conn => Formulae.AI._canGenerate(Formulae.AI._providerOf(conn), conn, "speech");

// Resets a role whose connection no longer exists, or can no longer play it:
// Images and Speech become "none"; Main the first connection that can answer, or none
// (the demo connection). Called after loading, deleting and editing.
// Returns whether anything changed.
Formulae.AI._checkRoles = function() {
	if (!Formulae.AI.providers) return false; // ai_models.js not loaded: nothing can be checked
	let changed = false;
	let find = id => Formulae.AI.connections.find(c => c.id === id);

	let main = find(Formulae.AI.activeConnectionId);
	if (Formulae.AI.activeConnectionId !== null && !(main && Formulae.AI.canBeMain(main))) {
		let first = Formulae.AI.connections.find(c => Formulae.AI.canBeMain(c));
		console.info(`AI connections: the Main connection is no longer available, now ${first ? `"${first.name}"` : "the demo connection"}`);
		Formulae.AI.activeConnectionId = first?.id ?? null;
		Formulae.AI._sessionStarted = false;
		changed = true;
	}

	let id = Formulae.AI.imageConnectionId;
	if (id !== "main" && id !== "none") {
		let conn = find(id);
		if (!(conn && Formulae.AI.canDrawImages(conn))) {
			console.info("AI connections: the Images connection is no longer available, now None");
			Formulae.AI.imageConnectionId = "none";
			changed = true;
		}
	}

	id = Formulae.AI.speechConnectionId;
	if (id !== "none") {
		let conn = find(id);
		if (!(conn && Formulae.AI.canSpeak(conn))) {
			console.info("AI connections: the Speech connection is no longer available, now None");
			Formulae.AI.speechConnectionId = "none";
			changed = true;
		}
	}
	return changed;
};

// The connection that generates the missing media of kind "image" or
// "speech" of an answer of mainInfo ({ provider, connection }), or null
Formulae.AI.getGenerator = function(kind, mainInfo) {
	let id = kind === "image" ? Formulae.AI.imageConnectionId : kind === "speech" ? Formulae.AI.speechConnectionId : "none";
	if (id === "none") return null;
	if (id === "main") return Formulae.AI._canGenerate(mainInfo.provider, mainInfo.connection, kind) ? mainInfo : null;
	let conn = Formulae.AI.connections.find(c => c.id === id);
	let provider = conn ? Formulae.AI._providerOf(conn) : null;
	return Formulae.AI._canGenerate(provider, conn, kind) ? { provider, connection: conn } : null;
};

// Falls back to the built-in demo connection when the user has none of their own
Formulae.AI.getActiveProvider = function() {
	let connection = Formulae.AI.connections.find(c => c.id === Formulae.AI.activeConnectionId);
	if (!connection) {
		if (!Formulae.AI.demoProvider) return null;
		return { provider: Formulae.AI.demoProvider, connection: { name: "Demo", parameters: {} } };
	}
	let provider = Formulae.AI.providers?.find(p => p.getProviderName() === connection.providerName);
	if (!provider) return null;
	return { provider, connection };
};

Formulae.AI._getPrimer = async function() {
	if (Formulae.AI._primerText === null) {
		let response = await fetch("formulae/ai_primer.md");
		Formulae.AI._primerText = await response.text();
	}
	return Formulae.AI._primerText;
};

Formulae.AI.extractMedia = function(xmlString) {
	let doc = new DOMParser().parseFromString(xmlString, "text/xml");
	let mediaMap = {};
	let counter = 0;
	doc.querySelectorAll("expression").forEach(el => {
		if (Formulae.AI.MEDIA_TAGS.has(el.getAttribute("tag"))) {
			if (el.getAttribute("Description") === "") el.removeAttribute("Description");
			let data = el.getAttribute("Value");
			if (data) {
				let ref = `media-${counter++}`;
				mediaMap[ref] = { data, format: el.getAttribute("Format") };
				el.removeAttribute("Value");
				el.removeAttribute("Format");
				el.setAttribute("MediaRef", ref);
			}
		}
	});
	return { strippedXml: new XMLSerializer().serializeToString(doc), mediaMap };
};

// ─── Conversation history ──────────────────────────────────────────────────
//
// The context of a prompt is derived from the rows above it, not from a hidden log:
// the converse pairs (input row + AI answer) from the nearest row flagged as a
// conversation start (inclusive), or from the top of the script. Computed results,
// composing rows, definition rows, rows of unknown origin and error answers are not
// sent. When the turns exceed the budget (characters, media data not counted),
// the oldest pairs are dropped whole.
//
// Media in earlier turns (phase 4, budget A): every item is numbered hist-0,
// hist-1, ... from the oldest kept pair, and sent again, newest first, while
// its data fits the media budget (base64 characters); older items become
// MediaRef="omitted", keeping their Description, if any. Media only drops off
// at the old end, so the history stays byte-stable and cacheable. Media of a
// user turn is attached to that turn; media of an answer to the user turn that
// follows it (OpenAI-compatible and Anthropic accept media only in user turns),
// for the last answer the current prompt ("carry").

Formulae.AI.HISTORY_BUDGET      = 200000; // ≈ 50k tokens
Formulae.AI.DEMO_HISTORY_BUDGET =  40000; // ≈ 10k tokens

Formulae.AI.MEDIA_BUDGET      = 8000000; // base64 characters, ≈ 6 MB of files, a few generated PNGs
Formulae.AI.DEMO_MEDIA_BUDGET = 2000000;

// Takes the data (Value, Format) out of the media expressions of a row's XML
// document and returns it; each one gets MediaRef="omitted" until the media
// budget decides. An empty Description is dropped.
//
// An audio clip with a Description (generated speech: its delivery and its
// words) is never sent again: it stays omitted, with its Description. The
// words are what later turns need; the audio would take the media budget
// (WAV, about 2.8 MB per minute) and fail on Main connections without audio
// input (Anthropic refuses it). Audio without a Description (recorded by the
// user, e.g. to be transcribed) is sent as before.
Formulae.AI._stripMedia = function(doc) {
	let items = [];
	doc.querySelectorAll("expression").forEach(el => {
		if (!Formulae.AI.MEDIA_TAGS.has(el.getAttribute("tag"))) return;
		if (el.getAttribute("Description") === "") el.removeAttribute("Description");
		if (!el.hasAttribute("Value") && !el.hasAttribute("MediaRef")) return;
		let data = el.getAttribute("Value");
		let spoken = el.getAttribute("tag") === "Audio.WaveformAudio" && el.hasAttribute("Description");
		if (data && !spoken) items.push({ el, data, format: el.getAttribute("Format") });
		el.removeAttribute("Value");
		el.removeAttribute("Format");
		el.setAttribute("MediaRef", "omitted");
	});
	return items;
};

// index: the row of the prompt being sent
// returns { turns: [{ role, content, media? }], carry: media for the current prompt }
Formulae.AI.buildHistory = async function(index, budget, mediaBudget) {
	let handlers = Formulae.handlers;
	if (handlers[index].conversationStart) return { turns: [], carry: {} };

	let first = 0;
	for (let i = index - 1; i >= 0; --i) {
		if (handlers[i].conversationStart) { first = i; break; }
	}

	let serialize = doc => new XMLSerializer().serializeToString(doc);
	let pairs = [];
	for (let i = first; i < index - 1; ++i) {
		let input = handlers[i], output = handlers[i + 1];
		if (input.type != Formulae.ROW_INPUT || output.type != Formulae.ROW_OUTPUT) continue;
		if (output.provenance?.source != "converse") continue;
		if (output.expression.getTag() == "Error") continue;

		let docs  = [ await input.expression.toXML(), await output.expression.toXML() ];
		let items = docs.map(doc => Formulae.AI._stripMedia(doc));
		pairs.push({ docs, items, size: serialize(docs[0]).length + serialize(docs[1]).length });
		++i; // the output row is consumed
	}

	let total = 0, kept = 0;
	for (let j = pairs.length - 1; j >= 0; --j) {
		if (total + pairs[j].size > budget) break;
		total += pairs[j].size;
		++kept;
	}
	if (kept < pairs.length) console.info(`AI history: ${pairs.length - kept} older pair(s) dropped, over the budget of ${budget} characters`);
	pairs = pairs.slice(pairs.length - kept);

	// media budget: numbered from the oldest, sent from the newest while it fits
	let all = pairs.flatMap(p => p.items.flat());
	all.forEach((item, k) => item.ref = `hist-${k}`);
	let used = 0, sent = 0;
	for (let k = all.length - 1; k >= 0; --k) {
		if (used + all[k].data.length > mediaBudget) break;
		used += all[k].data.length;
		all[k].sent = true;
		all[k].el.setAttribute("MediaRef", all[k].ref);
		++sent;
	}
	if (all.length > 0) console.info(`AI history: ${sent} media item(s) sent (${(used / 1e6).toFixed(1)} MB of base64), ${all.length - sent} omitted`);

	let mapOf = items => Object.fromEntries(items.filter(it => it.sent).map(it => [ it.ref, { data: it.data, format: it.format } ]));
	let turns = [], carry = {};
	for (let p of pairs) {
		let media = { ...carry, ...mapOf(p.items[0]) }; // the previous answer's media first
		turns.push(Object.keys(media).length > 0
			? { role: "user", content: serialize(p.docs[0]), media }
			: { role: "user", content: serialize(p.docs[0]) });
		turns.push({ role: "assistant", content: serialize(p.docs[1]) });
		carry = mapOf(p.items[1]);
	}
	return { turns, carry };
};

Formulae.AI.reinsertMedia = function(xmlString, mediaMap) {
	if (Object.keys(mediaMap).length === 0 && !xmlString.includes("MediaRef=")) return xmlString;
	let doc = new DOMParser().parseFromString(xmlString, "text/xml");
	doc.querySelectorAll("expression[MediaRef]").forEach(el => {
		let ref = el.getAttribute("MediaRef");
		let media = mediaMap[ref];
		if (media) {
			el.setAttribute("Value", media.data);
			if (media.format) el.setAttribute("Format", media.format);
			el.removeAttribute("MediaRef");
			// the prompt it was generated from becomes its description; for
			// speech, the delivery plus the words (later turns know what was
			// said and how)
			let prompt = el.getAttribute("Prompt")?.trim();
			let words = el.getAttribute("Text")?.trim();
			if (words) prompt = prompt ? `${prompt}: "${words}"` : `"${words}"`;
			el.removeAttribute("Prompt");
			el.removeAttribute("Text");
			el.removeAttribute("Kind");
			el.removeAttribute("Source");
			el.removeAttribute("Edit");
			// the size requested, which _fitMedia already applied
			el.removeAttribute("Width");
			el.removeAttribute("Height");
			el.removeAttribute("AspectRatio");
			if (prompt) el.setAttribute("Description", prompt);
		}
		else if (ref?.startsWith("gen-") && (el.getAttribute("Prompt")?.trim() || el.getAttribute("Text")?.trim())) {
			// not generated (no capability, or a failure): its description, as
			// text; for speech, the words
			let speech = el.getAttribute("tag") === "Audio.WaveformAudio" && el.getAttribute("Text")?.trim();
			let kind = speech ? "speech" : el.getAttribute("tag") === "Audio.WaveformAudio" ? "audio" : "image";
			let fallback = speech ? el.getAttribute("Text").trim() : el.getAttribute("Prompt")?.trim();
			if (!fallback) { el.parentNode?.removeChild(el); return; }
			console.warn(`AI response: placeholder MediaRef="${ref}" has no generated media, replaced by its ${speech ? "Text" : "Prompt"} as text`);
			let text = doc.createElement("expression");
			text.setAttribute("tag", "String.Text");
			text.setAttribute("Value", `[${kind}: ${fallback}]`);
			let replacement = text;
			// where a block is expected, a paragraph
			if (["Typesetting.MultiParagraph", "Typesetting.BulletedList", "Typesetting.NumberedList"].includes(el.parentNode?.getAttribute?.("tag"))) {
				replacement = doc.createElement("expression");
				replacement.setAttribute("tag", "Typesetting.Paragraph");
				replacement.appendChild(text);
			}
			el.parentNode.replaceChild(replacement, el);
		}
		else if (ref && (ref.startsWith("gen-") || ref.startsWith("hist-") || ref.startsWith("media-") || ref === "omitted")) { // unresolved
			if (ref.startsWith("gen-")) console.warn(`AI response: placeholder MediaRef="${ref}" has no generated media, removed`);
			el.parentNode?.removeChild(el);
		}
	});
	return new XMLSerializer().serializeToString(doc);
};

// Generates the gen-N placeholders of the response that have no media in
// mediaMap: images (Graphics.RasterGraphics) with the Images connection,
// speech (Audio.WaveformAudio with Kind="speech") with the Speech connection
// (getGenerator: the Main connection, another connection, or none). All the
// requests run together. Adds the media to mediaMap. Returns { usage, images,
// speech, problems }: usage is the Main connection's, with the generation requests
// added only when the Main connection made them (another connection has other
// models and prices); images and speech, when another connection made them,
// are { provider, model, count, cost } for the provenance. A placeholder that
// cannot be generated stays unresolved, and reinsertMedia turns it into its
// text. problems: why, for each placeholder not generated or generated
// worse than asked ("gen-1 (speech): Rate limit exceeded …"), shown in the
// answer's details (provenance.problems) and logged to the console.
//
// Images: drawn from their Prompt. A change of an earlier image ("make it
// bluer") carries Source (the MediaRef of that image, among the media sent:
// sentMedia) and Edit (the change, in the user's terms): the generator gets
// the source image and the Edit text, so it edits instead of redrawing
// (poc/image_edit_google.js, 2026-12-15: the pose and the scene were kept;
// the text alone drew a different scene). The wording matters: a description
// of the result recolored only the cat, "Make it bluer" tinted the whole
// picture. If the source image was not sent (omitted), the image is drawn
// from its Prompt alone.
//
// Source may list several MediaRefs ("media-0 media-1 media-2"): the first is
// the image to change, the others are references (a person, a shirt, ...),
// and Edit names them by MediaRef. All of them are sent, each labelled
// (poc/image_compose_google.js, 2026-12-20: with all three images the
// composition was right; with only the first, the man and the shirt were
// invented). A missing reference is skipped; a missing first image means the
// image is drawn from its Prompt.
//
// The size the placeholder asks for (_requestedSize) is passed to the
// generator, which maps it to its own parameters; _fitMedia then makes it
// exact.
//
// Speech: Text is the exact words, Prompt the delivery (who speaks and how).
Formulae.AI._generateMissingMedia = async function(info, responseXml, mediaMap, controller, usage, sentMedia = {}) {
	let problems = [];
	let problem = (ref, kind, message) => {
		console.warn(`AI response: ${ref} (${kind}): ${message}`);
		problems.push(`${ref} (${kind}): ${message}`);
	};
	if (!responseXml?.includes("gen-")) return { usage, images: null, speech: null, problems };
	let generators = { image: Formulae.AI.getGenerator("image", info), speech: Formulae.AI.getGenerator("speech", info) };
	let doc = new DOMParser().parseFromString(responseXml, "text/xml");
	let jobs = [];
	doc.querySelectorAll("expression[MediaRef]").forEach(el => {
		let ref = el.getAttribute("MediaRef");
		if (!ref.startsWith("gen-") || mediaMap[ref]) return;
		let tag = el.getAttribute("tag");
		let kind = tag === "Graphics.RasterGraphics" ? "image"
			: tag === "Audio.WaveformAudio" && el.getAttribute("Kind") === "speech" ? "speech"
			: null;
		if (kind === null) {
			problem(ref, tag === "Audio.WaveformAudio" ? "audio" : tag, `generated ${tag === "Audio.WaveformAudio" ? `audio of kind "${el.getAttribute("Kind") ?? ""}"` : tag} is not available`);
			return;
		}
		let prompt = el.getAttribute("Prompt")?.trim();
		let generator = generators[kind];

		if (kind === "speech") {
			let words = el.getAttribute("Text")?.trim();
			if (!words) { problem(ref, kind, "it has no Text, so it cannot be spoken"); return; }
			if (generator === null) { problem(ref, kind, "no connection speaks: Speech is None"); return; }
			jobs.push({ ref, kind, generator, request: { text: words, prompt: prompt ?? "" }, label: "speech" });
			return;
		}

		if (!prompt) { problem(ref, kind, "it has no Prompt, so it cannot be drawn"); return; }
		if (generator === null) {
			problem(ref, kind, "no connection draws images: " +
				(Formulae.AI.imageConnectionId === "none" ? "Images is None" : "the Main connection cannot draw images, and Images is \"Main connection\""));
			return;
		}
		let sourceRefs = (el.getAttribute("Source") ?? "").trim().split(/\s+/).filter(r => r);
		let sources = [];
		if (sourceRefs.length > 0) {
			if (!sentMedia[sourceRefs[0]]) problem(ref, kind, `it edits ${sourceRefs[0]}, which was not sent; drawn from its Prompt instead`);
			else sourceRefs.forEach(r => {
				if (sentMedia[r]) sources.push({ ref: r, ...sentMedia[r] });
				else problem(ref, kind, `it uses ${r} as a reference, which was not sent; skipped`);
			});
		}
		let edit = el.getAttribute("Edit")?.trim();
		let text = sources.length === 0 ? prompt : edit || (sources.length === 1
			? `Edit this image so that it matches: ${prompt}. Keep everything else (composition, pose, background, framing) unchanged.`
			: `Edit ${sources[0].ref}, using the other images as references, so that it matches: ${prompt}. Keep everything else in ${sources[0].ref} (composition, pose, background, framing) unchanged.`);
		// the size also as text: some models follow it (gemini-nano-banana-3
		// drew exactly 640 × 480 from "The image must be 640x480", 2026-12-19),
		// others ignore it (Muse Image 2); the Prompt itself stays free of it
		let size = Formulae.AI._requestedSize(el, false);
		if (size?.width) text += ` The image must be ${size.width} × ${size.height} pixels.`;
		else if (size)   text += ` The image must have a ${size.aspectRatio} aspect ratio.`;
		let label = sources.length > 0 ? `edit of ${sources[0].ref}${sources.length > 1 ? " + " + sources.slice(1).map(s => s.ref).join(", ") : ""}` : null;
		jobs.push({ ref, kind, generator, request: { prompt: text, sources, size }, label });
	});
	if (jobs.length === 0) return { usage, images: null, speech: null, problems };

	let start = performance.now();
	let results = await Promise.allSettled(jobs.map(job => job.generator.provider.onGenerateMedia(job.generator.connection.parameters, job.kind, job.request, controller)));
	let add = (a, u) => a === null ? { ...u } : { input: a.input + u.input, cached: a.cached + u.cached, output: a.output + u.output };
	let tally = { image: { count: 0, cost: null, usage: null }, speech: { count: 0, cost: null, usage: null } };
	results.forEach((result, i) => {
		let job = jobs[i];
		if (result.status === "rejected") {
			problem(job.ref, job.kind, `generation failed: ${result.reason?.message ?? result.reason}`);
			return;
		}
		let { media, usage: u } = result.value;
		let other = job.generator.connection !== info.connection;
		let t = tally[job.kind];
		if (u && !other) usage = add(usage, u);
		if (u && other)  t.usage = add(t.usage, u);
		if (u?.cost != null) t.cost = (t.cost ?? 0) + u.cost;
		if (media) { mediaMap[job.ref] = media; ++t.count; }
		else problem(job.ref, job.kind, `the connection returned no ${job.kind}`);
	});
	let by = [ "image", "speech" ]
		.filter(k => jobs.some(j => j.kind === k) && generators[k].connection !== info.connection)
		.map(k => `${k === "image" ? "images" : "speech"} by "${generators[k].connection.name}" (${generators[k].connection.parameters.model})`);
	console.info(`AI response: ${jobs.length} placeholder(s) generated${by.length > 0 ? ", " + by.join(", ") + "," : ""} in ${((performance.now() - start) / 1000).toFixed(1)} s:`,
		jobs.map(j => `${j.ref}${j.label ? ` (${j.label})` : ""} ${mediaMap[j.ref] ? "ok" : "failed"}`).join(", "));
	for (let k of [ "image", "speech" ]) {
		let t = tally[k];
		if (t.usage) console.info(`AI usage of the ${k === "image" ? "Images" : "Speech"} connection: input ${t.usage.input}, output ${t.usage.output}${t.cost != null ? `, cost $${t.cost.toFixed(4)}` : ""}`);
	}

	// for the provenance: only when another connection made them
	let record = k => {
		let g = generators[k];
		return g && g.connection !== info.connection && tally[k].count > 0 ? {
			provider: g.provider.getProviderName(),
			model:    g.connection.parameters.model ?? null,
			count:    tally[k].count,
			cost:     tally[k].cost
		} : null;
	};
	return { usage, images: record("image"), speech: record("speech"), problems };
};

// The size a gen-N image placeholder asks for: { width, height, ratio } (the
// Width and Height attributes, in pixels), { aspectRatio: "W:H", ratio } (the
// AspectRatio attribute), or null. Invalid values are ignored, with a warning
// when warn is true.
Formulae.AI._requestedSize = function(el, warn = true) {
	let ref = el.getAttribute("MediaRef");
	let w = el.getAttribute("Width"), h = el.getAttribute("Height"), ar = el.getAttribute("AspectRatio");
	if (w !== null || h !== null) {
		let width = Number(w ?? ""), height = Number(h ?? "");
		if (w?.trim() && h?.trim() && Number.isInteger(width) && Number.isInteger(height) && width >= 16 && height >= 16 && width <= 4096 && height <= 4096) {
			return { width, height, ratio: width / height };
		}
		if (warn) console.warn(`AI response: ${ref} has an invalid size (Width="${w}", Height="${h}"), ignored`);
	}
	if (ar !== null) {
		let m = ar.trim().match(/^(\d+(?:\.\d+)?)\s*:\s*(\d+(?:\.\d+)?)$/);
		if (m && Number(m[1]) > 0 && Number(m[2]) > 0) return { aspectRatio: `${m[1]}:${m[2]}`, ratio: Number(m[1]) / Number(m[2]) };
		if (warn) console.warn(`AI response: ${ref} has an invalid AspectRatio="${ar}", ignored`);
	}
	return null;
};

// Gives each generated image of the answer the size its placeholder asks for,
// whoever drew it (the Main model or the Images connection): Width × Height
// exactly (center-cropped first if the shape differs, then scaled);
// AspectRatio by center-cropping, when the shape is off by more than 1%. An
// edit with no size gets the size of the image it changes. The generators
// also get the size as parameters, but these are not enough: models draw at
// a few fixed sizes (poc/image_size.js, 2026-12-26: Muse Image 2 drew exactly
// 800 × 600 with size=800x600, but Gemini's 4:3 at 1K was 1200 × 896; with no
// parameter they drew 1792 × 1344 and 1408 × 768). The result is a PNG, the
// format Graphics.RasterGraphics stores anyway. A failure keeps the image as
// drawn.
Formulae.AI._fitMedia = async function(responseXml, mediaMap, sentMedia = {}) {
	if (!responseXml?.includes("gen-")) return;
	let doc = new DOMParser().parseFromString(responseXml, "text/xml");
	let tasks = [];
	doc.querySelectorAll("expression[MediaRef]").forEach(el => {
		let ref = el.getAttribute("MediaRef");
		let media = mediaMap[ref];
		if (!ref.startsWith("gen-") || !media?.format?.startsWith("image/")) return;
		let size = Formulae.AI._requestedSize(el);
		let source = null;
		if (size === null) {
			source = sentMedia[(el.getAttribute("Source") ?? "").trim().split(/\s+/)[0]] ?? null;
			if (source === null) return;
		}
		tasks.push(Formulae.AI._resizeImage(media, size, source).then(
			fitted => {
				if (fitted === null) return;
				mediaMap[ref] = fitted.media;
				console.info(`AI response: ${ref} resized from ${fitted.from} to ${fitted.to}${size ? "" : ", the size of the image it changes"}`);
			},
			e => console.warn(`AI response: ${ref} could not be resized (${e.message}), kept as drawn`)
		));
	});
	await Promise.all(tasks);
};

Formulae.AI._decodeImage = media => new Promise((resolve, reject) => {
	let img = new Image();
	img.onload = () => resolve(img);
	img.onerror = () => reject(new Error(`cannot decode ${media.format}`));
	img.src = `data:${media.format};base64,${media.data}`;
});

// Resizes an image to size (see _fitMedia), or to the size of source when
// size is null. Returns { media, from, to }, or null when it already fits.
Formulae.AI._resizeImage = async function(media, size, source) {
	let img = await Formulae.AI._decodeImage(media);
	let w0 = img.naturalWidth, h0 = img.naturalHeight;
	let width, height;
	if (size?.width) {
		width = size.width; height = size.height;
	}
	else if (size) { // a shape only: crop, keeping the scale
		if (Math.abs(w0 / h0 / size.ratio - 1) <= 0.01) return null;
		if (w0 / h0 > size.ratio) { height = h0; width = Math.round(h0 * size.ratio); }
		else                      { width = w0; height = Math.round(w0 / size.ratio); }
	}
	else {
		let s = await Formulae.AI._decodeImage(source);
		width = s.naturalWidth; height = s.naturalHeight;
	}
	if (width === w0 && height === h0) return null;

	// the centered part of the image with the target shape, scaled to the target size
	let target = width / height, sx = 0, sy = 0, sw = w0, sh = h0;
	if (Math.abs(w0 / h0 / target - 1) > 0.01) {
		if (w0 / h0 > target) { sw = Math.round(h0 * target); sx = Math.round((w0 - sw) / 2); }
		else                  { sh = Math.round(w0 / target); sy = Math.round((h0 - sh) / 2); }
	}
	let canvas = document.createElement("canvas");
	canvas.width = width;
	canvas.height = height;
	let context = canvas.getContext("2d");
	context.imageSmoothingQuality = "high";
	context.drawImage(img, sx, sy, sw, sh, 0, 0, width, height);
	let url = canvas.toDataURL("image/png");
	return {
		media: { data: url.slice(url.indexOf(",") + 1), format: "image/png" },
		from:  `${w0} × ${h0}`,
		to:    `${width} × ${height}`
	};
};

// Builds the answer for a response that carries media but no valid expression
// (media-only models, e.g. image models answering with just the image): each
// item centered, preceded by the loose text, if any, as a caption. Uses the
// gen-N placeholders, which reinsertMedia then fills.
Formulae.AI.wrapMedia = function(text, mediaMap) {
	let doc = document.implementation.createDocument(null, null);
	let expr = (tag, attrs = {}, ...children) => {
		let el = doc.createElement("expression");
		el.setAttribute("tag", tag);
		for (let [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
		children.forEach(c => el.appendChild(c));
		return el;
	};

	let blocks = [];
	let caption = text?.trim();
	if (caption && !caption.startsWith("<")) { // loose prose, not broken XML
		blocks.push(expr("Typesetting.Paragraph", {}, expr("String.Text", { Value: caption })));
	}
	for (let [ref, media] of Object.entries(mediaMap)) {
		let tag = media.format?.startsWith("image/") ? "Graphics.RasterGraphics" :
		          media.format?.startsWith("audio/") ? "Audio.WaveformAudio" : null;
		if (tag === null) {
			console.warn(`AI response: generated media ${ref} of format ${media.format} cannot be shown, dropped`);
			continue;
		}
		blocks.push(expr("Typesetting.Centering", {}, expr(tag, { MediaRef: ref })));
	}

	let root = blocks.length === 1 ? blocks[0] : expr("Typesetting.MultiParagraph", {}, ...blocks);
	return new XMLSerializer().serializeToString(root);
};

// ─── Tier 1: structural response validation ────────────────────────────────
//
// Whether an arbitrary combination of expression + subexpressions is
// *meaningful* is undecidable in general -- see "Why this is a limitation,
// not a scoping gap" in wip/converse/svg graphics/svg graphics.md. What IS
// decidable, and what Formulae.xmlToExpression already checks for every
// node as it deserializes (recursively -- the same parse used to actually
// display a response): does the tag exist, is the child count right for
// that tag, do the serialization attributes parse. This section re-checks
// exactly that, nothing more, plus two things that are still pure syntax,
// not semantics: the response's top-level tag must be one of ai_primer.md's
// "AI response structure" list, and (unlike the general case) a
// Graphics.VectorGraphics "Value" attribute must itself be well-formed
// SVG/XML -- Fōrmulæ's own deserializer treats that attribute as an opaque
// string and has no visibility into it, but well-formedness of embedded XML
// is exactly as checkable as well-formedness of the outer XML.

// Keep in sync with ai_primer.md's "AI response structure" section.
Formulae.AI.RESPONSE_WRAPPER_TAGS = new Set([
	"Typesetting.Paragraph",
	"Typesetting.Centering",
	"Typesetting.MultiParagraph",
	"Typesetting.BulletedList",
	"Typesetting.NumberedList"
]);

Formulae.AI.MAX_STRUCTURAL_RETRIES = 1;

// xmlToExpression (permissive mode, the same mode used to display a
// response) never throws for a bad tag/arity/attribute -- it substitutes a
// marker expression in place of the bad node and keeps going, so this walks
// the already-parsed tree looking for one, at any depth.
Formulae.AI._findStructuralError = function(expression) {
	if (expression instanceof Formulae.UnknownExpression) {
		return { kind: "unknownTag", tag: expression.getTag() };
	}
	if (expression instanceof Formulae.IllegalArgumentsExpression) {
		return { kind: "illegalArguments", tag: expression.getTag(), count: expression.children.length };
	}
	if (expression instanceof Expression.ErrorExpression) {
		return { kind: "badAttribute", detail: expression.description };
	}
	if (expression.getTag() === "Graphics.VectorGraphics") {
		let svgText = expression.get("Value");
		if (typeof svgText === "string" && svgText.length > 0) {
			let parserError = new DOMParser().parseFromString(svgText, "image/svg+xml").querySelector("parsererror");
			if (parserError) {
				return { kind: "invalidSvg", detail: parserError.textContent.slice(0, 200) };
			}
		}
	}
	for (let child of expression.children) {
		let found = Formulae.AI._findStructuralError(child);
		if (found) return found;
	}
	return null;
};

// ─── Malformed XML: repair and diagnosis ───────────────────────────────────

Formulae.AI._hasParserError = xml =>
	new DOMParser().parseFromString(xml, "text/xml").getElementsByTagName("parsererror").length > 0;

// Repairs the one malformation that has a single possible reading: surplus
// </expression> closers after the top-level expression is already complete
// (seen with gemini-3.5-flash-lite, which kept repeating it on the corrective
// retry). Closers are removed from the end only, and a result is accepted
// only if it parses cleanly, so every closer removed closed nothing. Anything
// else is returned unchanged, for the corrective retry.
Formulae.AI._repairXml = function(xml) {
	if (xml == null || xml.trim() === "" || !Formulae.AI._hasParserError(xml)) return xml;
	const closer = /<\/expression\s*>$/;
	let text = xml.trimEnd(), removed = 0;
	while (closer.test(text)) {
		text = text.replace(closer, "").trimEnd();
		++removed;
		if (!Formulae.AI._hasParserError(text)) {
			console.info(`AI response repaired: ${removed} surplus </expression> removed at the end`);
			return text;
		}
	}
	return xml;
};

// Says where the nesting of a malformed response goes wrong, more precisely
// than the XML parser's message, which only reports where the parser gave up.
// Phrased for both audiences: the model (corrective retry) and the reader
// (final error). Returns null when the nesting is fine or the response is
// broken in a way this does not analyze (a malformed tag, stray text inside):
// the parser's own message is then all there is.
Formulae.AI._diagnoseNesting = function(xml) {
	if (xml == null) return null;

	// attribute values are matched as whole quoted strings, so a raw ">" inside
	// one (e.g. SVG source) cannot end a tag early
	const token     = /<expression((?:\s+[^\s=\/>]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<\/expression\s*>/g;
	const attribute = /([^\s=\/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
	const closers   = /<\/expression\s*>/g;

	const tagOf = attributes => {
		for (let a of attributes.matchAll(attribute)) {
			if (a[1] === "tag") return a[2] ?? a[3];
		}
		return "?";
	};
	const where = i => {
		let before = xml.slice(0, i);
		let column = i - before.lastIndexOf("\n");
		if (!xml.includes("\n")) return `column ${column}`;
		return `line ${(before.match(/\n/g)?.length ?? 0) + 1}, column ${column}`;
	};
	const snippet = i => {
		let s = xml.slice(i, i + 60).replace(/\s+/g, " ");
		return `"${s}${xml.length > i + 60 ? "…" : ""}"`;
	};
	const plural = (k, one, many) => k === 1 ? one : many;

	// an XML declaration is allowed before the root
	let first = xml.match(/^\s*(<\?xml[^?]*\?>\s*)?/)[0].length;
	if (first === xml.length) return null;
	if (!xml.startsWith("<expression", first)) {
		return `The response must start directly with <expression, with nothing before it (no prose, no markdown code fence). Remove ${snippet(first)} and anything else before the first <expression.`;
	}

	let stack = [], root = null, rootClose = -1, rootEnd = -1, pos = first;
	token.lastIndex = first;
	for (let m; rootEnd < 0 && (m = token.exec(xml)) !== null; ) {
		if (xml.slice(pos, m.index).trim() !== "") return null; // stray text or a malformed tag
		if (m[0].startsWith("</")) {
			stack.pop();
			if (stack.length === 0) { rootClose = m.index; rootEnd = token.lastIndex; }
		}
		else {
			let element = { tag: tagOf(m[1]), index: m.index };
			if (root === null) root = element;
			if (m[2] !== "/") stack.push(element);
			else if (element === root) { rootClose = m.index; rootEnd = token.lastIndex; }
		}
		pos = token.lastIndex;
	}

	if (rootEnd >= 0) {
		let rest = xml.slice(rootEnd);
		if (rest.trim() === "") return null; // the nesting is fine, the problem is elsewhere
		let restStart = rootEnd + rest.search(/\S/);
		if (/^(\s*<\/expression\s*>)+\s*$/.test(rest)) {
			let k = rest.match(closers).length;
			return `It has ${k} more </expression> than needed: the top-level <expression tag="${root.tag}"> is already closed at ${where(rootClose)}, so ` +
				plural(k, `the </expression> at ${where(restStart)} closes nothing. Remove it.`, `the ${k} </expression> after it close nothing. Remove them.`);
		}
		if (!/<\/?expression/.test(rest)) {
			return `There is text after the top-level <expression tag="${root.tag}">, which ends at ${where(rootEnd - 1)}: ${snippet(restStart)}. The response must be the XML only; remove that text.`;
		}
		return `The top-level <expression tag="${root.tag}"> is already closed at ${where(rootClose)}, but more content follows it at ${where(restStart)}: ${snippet(restStart)}. ` +
			`An </expression> before that point closes an element too early (for example, a paragraph closed before its last inline items), leaving the rest outside. Move it to the right place.`;
	}

	if (xml.slice(pos).trim() !== "") return null; // stray text at the end
	if (stack.length > 0) {
		let open = stack.map(e => `<expression tag="${e.tag}"> (${where(e.index)})`);
		return `${plural(open.length, "This element is", "These elements are")} never closed (outermost first): ${open.join(", ")}. Add the missing </expression> at the right place.`;
	}
	return null;
};

// Deliberately does not attempt to judge whether the response is a sensible
// combination of expressions, or whether it satisfies the prompt -- both
// are undecidable in general (see file header). Promises returned by
// deserialization (async follow-up work like image decoding) are
// deliberately not awaited here -- they're about populating a display
// cache, not about structural validity.
Formulae.AI._validateStructure = function(responseXml) {
	if (responseXml == null || responseXml.trim() === "") {
		return { valid: false, kind: "empty" };
	}

	// DOMParser does not throw on malformed XML: it returns a document with a
	// <parsererror> element (Firefox: as the root; Chrome: inside a partial
	// document). Its message says what and where, so the model can fix it.
	let doc = new DOMParser().parseFromString(responseXml, "text/xml");
	let parserError = doc.getElementsByTagName("parsererror")[0];
	if (parserError) {
		// Chrome puts the message in a <div>; Firefox adds a <sourcetext> echo, left out
		let message = (parserError.querySelector("div") ?? parserError).cloneNode(true);
		message.querySelectorAll("sourcetext").forEach(e => e.remove());
		let detail = message.textContent.replace(/\s+/g, " ").trim().slice(0, 300);
		return { valid: false, kind: "malformedXml", detail, hint: Formulae.AI._diagnoseNesting(responseXml) };
	}

	let expression, promises = [];
	try {
		expression = Formulae.xmlElementToExpression(doc.documentElement, promises);
	}
	catch (e) {
		return { valid: false, kind: "unparseable", detail: e.message };
	}
	finally {
		// Pending loads (images) are not needed to check the structure. A media
		// placeholder (MediaRef, no Value yet) fails to load: ignore it, instead
		// of an uncaught rejection.
		promises.forEach(p => p.catch(() => {}));
	}

	let badNode = Formulae.AI._findStructuralError(expression);
	if (badNode) return { valid: false, ...badNode };

	if (!Formulae.AI.RESPONSE_WRAPPER_TAGS.has(expression.getTag())) {
		return { valid: false, kind: "badWrapper", tag: expression.getTag() };
	}

	return { valid: true };
};

// Generated mechanically from what the check actually found -- this is
// general-purpose and needs to explain different problems on different
// responses, not just one hardcoded complaint.
Formulae.AI._buildCorrection = function(verdict) {
	switch (verdict.kind) {
		case "unknownTag":
			return `Your response used the tag "${verdict.tag}", which does not exist in Fōrmulæ. Please provide a corrected response using only valid Fōrmulæ expression tags.`;
		case "illegalArguments":
			return `Your response used the tag "${verdict.tag}" with ${verdict.count} subexpression(s), which is not a number of subexpressions it accepts. Please provide a corrected response with the right number of subexpressions for that tag.`;
		case "badAttribute":
			return `Your response had an invalid attribute value: ${verdict.detail}. Please provide a corrected response with valid attribute values.`;
		case "invalidSvg":
			return `The SVG markup inside your Graphics.VectorGraphics "Value" attribute is not well-formed XML (${verdict.detail}) -- this is separate from the outer Fōrmulæ XML, which was fine. A common cause is a missing "&gt;" closing an element's opening tag. Please provide a corrected response with well-formed SVG markup in the Value attribute.`;
		case "badWrapper":
			return `Your response's top-level expression was "${verdict.tag}", but a Fōrmulæ AI response must always be one of: Typesetting.Paragraph, Typesetting.Centering (wrapping a displayed expression), Typesetting.MultiParagraph, or a typesetting list (Typesetting.BulletedList / Typesetting.NumberedList). Please provide a corrected response wrapped in one of these.`;
		case "malformedXml":
			if (verdict.hint) {
				return `Your response is not well-formed XML: ${verdict.detail}. ${verdict.hint} Provide the complete corrected response.`;
			}
			return `Your response is not well-formed XML: ${verdict.detail}. Usually an </expression> closes an element too early (for example, a paragraph closed before its last inline items, which leaves them outside it), or one is missing. Check that every <expression> is closed exactly once, at the right place, and provide the complete corrected response.`;
		case "empty":
			return "Your response was empty. Please provide the complete response as a single <expression> element.";
		case "unparseable":
			return `Your response could not be parsed as a Fōrmulæ expression (${verdict.detail}). Please provide a corrected response as a single well-formed <expression> element.`;
		default:
			return "Your response was not a valid Fōrmulæ expression. Please provide a corrected response.";
	}
};

// Returns { xml, provider, model, reasoning, usage }. The last four describe how
// the answer was produced (output provenance); model, reasoning and usage
// ({ input, cached, output } tokens, summed over a corrective retry) may be null.
// history: earlier turns, see Formulae.AI.buildHistory
// carry: media of the last answer in the history, attached to the current prompt
Formulae.AI.sendToAI = async function(xmlString, controller, history = [], carry = {}) {
	let info = Formulae.AI.getActiveProvider();
	if (!info) throw new Error("No active AI connection configured");
	let primer = await Formulae.AI._getPrimer();
	if (!Formulae.AI._sessionStarted) {
		await info.provider.onStart(info.connection.parameters, primer);
		Formulae.AI._sessionStarted = true;
	}
	let { strippedXml, mediaMap } = Formulae.AI.extractMedia(xmlString);

	// One corrective retry, at most, on top of the normal single round trip.
	// On a corrective retry, the model is re-shown the original prompt, with
	// its media (a history turn may carry media, user turns only), and its
	// own invalid response, then asked to fix it. The model may need the media
	// again: when the first answer was empty, it has nothing to recycle. The
	// replayed request is the one just sent, so prompt caching makes it cheap.
	// A cut-off answer (max tokens reached) is not retried: the same limit
	// would cut it again.
	let currentXml = strippedXml, currentMediaMap = { ...carry, ...mediaMap };
	// every media item sent, so an answer can show an earlier one again (hist-N)
	let sentMedia = Object.assign({}, ...history.map(t => t.media ?? {}), currentMediaMap);
	let responseXml, responseMediaMap, model, reasoning, usage = null, verdict;

	for (let attempt = 0; ; attempt++) {
		let result = await info.provider.onPrompt(
			info.connection.parameters, primer, currentXml, currentMediaMap, controller, history
		);
		({ responseXml, responseMediaMap, model, reasoning } = result);

		// usage adds up over the corrective retry
		if (result.usage) {
			let u = result.usage;
			console.info(`AI usage: input ${u.input}, cached ${u.cached}, output ${u.output}`);
			usage = usage === null ? { ...u } : {
				input:  usage.input  + u.input,
				cached: usage.cached + u.cached,
				output: usage.output + u.output
			};
		}

		if (result.truncated) {
			console.warn("AI answer cut off at the output token limit", responseXml);
			let maxTokens = info.connection.parameters?.maxTokens;
			throw new Error(
				"The answer was cut off at the connection's limit of " +
				(maxTokens ? `${maxTokens} output tokens` : "output tokens") +
				" (Max tokens). Reasoning models spend part of it on reasoning. " +
				"Raise Max tokens in Settings → AI connections."
			);
		}

		responseXml = Formulae.AI._repairXml(responseXml);
		verdict = Formulae.AI._validateStructure(responseXml);
		let mediaRefs = Object.keys(responseMediaMap ?? {});
		if (verdict.valid) {
			let unreferenced = mediaRefs.filter(ref => !responseXml.includes(`"${ref}"`)).length;
			if (unreferenced > 0) console.warn(`AI response: ${unreferenced} generated media item(s) not referenced, dropped`);
			break;
		}
		// media with no valid expression (media-only models, e.g. an image
		// model answering with just the image): the expression is built around
		// the media. No retry: it would lose the media, and the new answer may
		// have none.
		if (mediaRefs.length > 0) {
			console.info(`AI response: media without a valid expression (${verdict.kind}), wrapped`, responseXml);
			responseXml = Formulae.AI.wrapMedia(responseXml, responseMediaMap);
			verdict = { valid: true };
			break;
		}
		console.warn(`AI response rejected (${verdict.kind}${verdict.tag ? ", " + verdict.tag : ""}${verdict.detail ? ": " + verdict.detail : ""})` +
			(verdict.hint ? " " + verdict.hint : "") +
			(attempt < Formulae.AI.MAX_STRUCTURAL_RETRIES ? ", asking for a correction" : ""), responseXml);
		if (attempt >= Formulae.AI.MAX_STRUCTURAL_RETRIES) break;

		history = [
			...history,
			{ role: "user",      content: currentXml, media: currentMediaMap },
			// some APIs (Anthropic) reject a message with empty content
			{ role: "assistant", content: responseXml?.trim() ? responseXml : "(empty response)" }
		];
		currentXml = Formulae.AI._buildCorrection(verdict);
		currentMediaMap = {};
	}

	// Still invalid after the correction. An answer that only has bad nodes
	// (unknown tag, wrong arity, bad attribute, bad SVG, wrong wrapper) is shown
	// as it is: the permissive parse marks just those nodes, the rest is useful.
	// One that cannot be parsed at all would only show as "This is not a
	// Fōrmulæ expression", hiding the cause, so it becomes an error row.
	const again = "even after a request for correction";
	switch (verdict.valid ? null : verdict.kind) {
		case "malformedXml":
			throw new Error(`The model's answer was not well-formed XML, ${again}: ${verdict.detail}.` + (verdict.hint ? " " + verdict.hint : ""));
		case "empty":
			throw new Error(`The model's answer was empty, ${again}.`);
		case "unparseable": {
			let start = responseXml.trim().slice(0, 80).replace(/\s+/g, " ");
			throw new Error(`The model's answer is not a Fōrmulæ expression, ${again}. It starts with: ${start}${responseXml.trim().length > 80 ? "…" : ""}`);
		}
	}

	// Generated images the model did not attach itself are generated from the
	// Prompt attribute of their gen-N placeholder, all at once.
	responseMediaMap = { ...responseMediaMap };
	let generated = await Formulae.AI._generateMissingMedia(info, responseXml, responseMediaMap, controller, usage, sentMedia);
	usage = generated.usage;
	// the size each placeholder asks for (Width, Height, AspectRatio)
	await Formulae.AI._fitMedia(responseXml, responseMediaMap, sentMedia);

	return {
		xml:       Formulae.AI.reinsertMedia(responseXml, { ...sentMedia, ...responseMediaMap }),
		provider:  info.provider.getProviderName(),
		model:     model ?? null,
		reasoning: reasoning ?? null,
		usage,
		images:    generated.images, // drawn by the Images connection, when it is not the Main one
		speech:    generated.speech, // spoken by the Speech connection
		problems:  generated.problems // why placeholders were not generated (or worse than asked)
	};
};

// ─── Demo connection restrictions ──────────────────────────────────────────
//
// The Gemini API Additional Terms forbid offering the API to people under 18,
// and forbid offering the unpaid tier to users in the EEA, Switzerland or the
// UK. Age is self-declared once and remembered; the region is guessed from the
// browser's time zone and checked every time.

const AI_DEMO_CONSENT_KEY = "aiDemoConsent";

// Time zones of the EEA (EU, Iceland, Liechtenstein, Norway), Switzerland and
// the UK, including EU outermost regions, plus a few nearby zones and legacy
// aliases, on the safe side
Formulae.AI.DEMO_RESTRICTED_TIME_ZONES = new Set([
	"Europe/Vienna", "Europe/Brussels", "Europe/Sofia", "Europe/Zagreb",
	"Asia/Nicosia", "Asia/Famagusta", "Europe/Nicosia", "Europe/Prague",
	"Europe/Copenhagen", "Atlantic/Faroe", "Europe/Tallinn", "Europe/Helsinki",
	"Europe/Mariehamn", "Europe/Paris", "America/Cayenne", "America/Guadeloupe",
	"America/Martinique", "America/Marigot", "Indian/Reunion", "Indian/Mayotte",
	"Europe/Berlin", "Europe/Busingen", "Europe/Athens", "Europe/Budapest",
	"Europe/Dublin", "Eire", "Europe/Rome", "Europe/Riga", "Europe/Vilnius",
	"Europe/Luxembourg", "Europe/Malta", "Europe/Amsterdam", "Europe/Warsaw",
	"Poland", "Europe/Lisbon", "Atlantic/Madeira", "Atlantic/Azores", "Portugal",
	"Europe/Bucharest", "Europe/Bratislava", "Europe/Ljubljana", "Europe/Madrid",
	"Africa/Ceuta", "Atlantic/Canary", "Europe/Stockholm",
	"Atlantic/Reykjavik", "Iceland", "Europe/Vaduz", "Europe/Oslo",
	"Arctic/Longyearbyen", "Atlantic/Jan_Mayen",
	"Europe/Zurich",
	"Europe/London", "Europe/Belfast", "GB", "GB-Eire", "Europe/Guernsey",
	"Europe/Isle_of_Man", "Europe/Jersey", "Europe/Gibraltar",
	"CET", "MET", "EET", "WET"
]);

Formulae.AI._browserTimeZone = function() {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
	}
	catch (e) {
		return "";
	}
};

Formulae.AI.isDemoRestrictedRegion = () => Formulae.AI.DEMO_RESTRICTED_TIME_ZONES.has(Formulae.AI._browserTimeZone());

Formulae.AI.isDemoAllowed = function() {
	return !Formulae.AI.isDemoRestrictedRegion() && window.localStorage.getItem(AI_DEMO_CONSENT_KEY) === "1";
};

// Shows why the demo can't be used yet; calls onAccept if the user confirms their age
Formulae.AI.showDemoDialog = function(onAccept) {
	let table = document.createElement("table");
	table.classList.add("bordered");

	if (Formulae.AI.isDemoRestrictedRegion()) {
		table.innerHTML = `
<tr><th>Free demo AI
<tr><td>
  You have no AI connection of your own, and the free demo AI is not available in the<br>
  European Economic Area, Switzerland or the United Kingdom (detected from your time zone,<br>
  <code>${Formulae.AI._esc(Formulae.AI._browserTimeZone())}</code>). To converse, connect your own AI model.
<tr><td align=center>
  <button id="ai-demo-close">Close</button>&nbsp;
  <button id="ai-demo-connections">Use my own AI&#x2026;</button>`;
		Formulae.setModal(table);
	}
	else {
		// The wording about Google's use of prompts applies to the unpaid tier only
		table.innerHTML = `
<tr><th>Free demo AI
<tr><td>
  You have no AI connection of your own, so Fōrmulæ will use its free demo AI, provided by Google Gemini.
  <ul>
    <li>You must be 18 years of age or older to use it.
    <li>Your prompts are sent to Google, which may use them to improve its products.<br>
        Do not include personal or confidential information.
    <li>It is shared with other users and has a daily usage limit.<br>
        When the limit is reached, or demand is high, a request can fail; try again later.
  </ul>
  <label><input type="checkbox" id="ai-demo-age"> I am 18 years of age or older</label>
<tr><td align=center>
  <button id="ai-demo-close">Cancel</button>&nbsp;
  <button id="ai-demo-connections">Use my own AI&#x2026;</button>&nbsp;
  <button id="ai-demo-accept" disabled>Continue</button>`;
		Formulae.setModal(table);

		let accept = table.querySelector("#ai-demo-accept");
		table.querySelector("#ai-demo-age").onchange = event => accept.disabled = !event.target.checked;
		accept.onclick = () => {
			window.localStorage.setItem(AI_DEMO_CONSENT_KEY, "1");
			Formulae.resetModal();
			onAccept();
		};
	}

	table.querySelector("#ai-demo-close").onclick = () => Formulae.resetModal();
	table.querySelector("#ai-demo-connections").onclick = () => Formulae.AI.showConnectionsManager();
};

// ─── UI ────────────────────────────────────────────────────────────────────

Formulae.AI.showConnectionsManager = function() {
	Formulae.AI._showMainView();
};

Formulae.AI._showMainView = function() {
	let esc = Formulae.AI._esc;
	let table = document.createElement("table");
	table.classList.add("bordered");
	
	let rows = "";
	if (Formulae.AI.connections.length === 0) {
		rows = `<tr><td colspan=4 align=center><em>No connections defined — using the free demo AI (Google Gemini)</em></td></tr>`;
	}
	else {
		Formulae.AI.connections.forEach(conn => {
			let isActive = conn.id === Formulae.AI.activeConnectionId;
			let canBeMain = Formulae.AI.canBeMain(conn);
			rows += `
<tr>
  <td>${esc(conn.name)}</td>
  <td>${esc(conn.providerName)}</td>
  <td align=center><input type="radio" name="ai-active" data-id="${esc(conn.id)}"${isActive ? " checked" : ""}${canBeMain ? "" : ` disabled title="This connection does not write text (its Output has no Text); it can be the Images or Speech connection"`}></td>
  <td>
    <button data-action="edit"   data-id="${esc(conn.id)}">Edit</button>&nbsp;
    <button data-action="delete" data-id="${esc(conn.id)}">Delete</button>
  </td>
</tr>`;
		});
	}
	
	// Images connection: "Main connection", "None", or a connection that can draw images
	let imageOptions = [ [ "main", "Main connection" ], [ "none", "None" ] ]
		.concat(Formulae.AI.connections.filter(c => Formulae.AI.canDrawImages(c)).map(c => [ c.id, c.name ]))
		.map(([ value, label ]) => `<option value="${esc(value)}"${value === Formulae.AI.imageConnectionId ? " selected" : ""}>${esc(label)}</option>`)
		.join("");

	// Speech connection: "None", or a connection that can speak
	let speechOptions = [ [ "none", "None" ] ]
		.concat(Formulae.AI.connections.filter(c => Formulae.AI.canSpeak(c)).map(c => [ c.id, c.name ]))
		.map(([ value, label ]) => `<option value="${esc(value)}"${value === Formulae.AI.speechConnectionId ? " selected" : ""}>${esc(label)}</option>`)
		.join("");

	table.innerHTML = `
<tr><th colspan=4>AI Connections
<tr><th>Name</th><th>Provider</th><th>Main</th><th>Actions</th>
${rows}
<tr><td colspan=4>
  <label>Images: <select id="ai-imageConnection">${imageOptions}</select></label><br>
  <small>Draws the images the answer describes but does not include. The image descriptions, and the images to edit, are sent to this connection.</small>
</td></tr>
<tr><td colspan=4>
  <label>Speech: <select id="ai-speechConnection">${speechOptions}</select></label><br>
  <small>Speaks the texts the answer asks to be read aloud. The words, and how they must be spoken, are sent to this connection.</small>
</td></tr>
<tr><td colspan=4>
  <label title="Records the model's reasoning and the token usage of new answers, saved with the document and shown in the AI details view"><input type="checkbox" id="ai-debugInfo"> Development/debug info</label>
</td></tr>
<tr><td colspan=4 align=center>
  <button id="ai-add">Add&#x2026;</button>&nbsp;
  <button id="ai-close">Close</button>
</td></tr>`;
	
	Formulae.setModal(table);

	let debugInfo = table.querySelector("#ai-debugInfo");
	debugInfo.checked = Formulae.AI.isDebugInfo();
	debugInfo.onchange = () => Formulae.AI.setDebugInfo(debugInfo.checked);

	let imageConnection = table.querySelector("#ai-imageConnection");
	imageConnection.onchange = () => {
		Formulae.AI.imageConnectionId = imageConnection.value;
		Formulae.AI._save();
	};

	let speechConnection = table.querySelector("#ai-speechConnection");
	speechConnection.onchange = () => {
		Formulae.AI.speechConnectionId = speechConnection.value;
		Formulae.AI._save();
	};

	table.querySelectorAll("input[type=radio][name=ai-active]").forEach(radio => {
		radio.onchange = () => {
			Formulae.AI.activeConnectionId = radio.dataset.id;
			Formulae.AI._sessionStarted = false;
			Formulae.AI._save();
		};
	});
	
	table.querySelectorAll("button[data-action]").forEach(btn => {
		if (btn.dataset.action === "edit") {
			btn.onclick = async () => {
				let conn = Formulae.AI.connections.find(c => c.id === btn.dataset.id);
				if (!conn) return;
				let provider = Formulae.AI.providers?.find(p => p.getProviderName() === conn.providerName);
				if (!provider) return;
				let result = await provider.configure(conn.parameters, conn.name, conn.id);
				if (result !== null) {
					const { name: newName, ...params } = result;
					conn.name = newName;
					conn.parameters = params;
					if (conn.id === Formulae.AI.activeConnectionId) {
						Formulae.AI._sessionStarted = false;
					}
					Formulae.AI._checkRoles(); // it may no longer play its roles
					Formulae.AI._save();
				}
				Formulae.AI._showMainView();
			};
		}
		else if (btn.dataset.action === "delete") {
			btn.onclick = () => {
				let conn = Formulae.AI.connections.find(c => c.id === btn.dataset.id);
				if (!conn) return;
				if (!confirm(`Delete connection "${conn.name}"?`)) return;
				Formulae.AI.connections = Formulae.AI.connections.filter(c => c.id !== btn.dataset.id);
				// Main moves to the first connection that can answer (or the demo), Images to None
				Formulae.AI._checkRoles();
				Formulae.AI._save();
				Formulae.AI._showMainView();
			};
		}
	});
	
	table.querySelector("#ai-add").onclick = () => Formulae.AI._showAddStep();
	table.querySelector("#ai-close").onclick = () => Formulae.resetModal();
};

Formulae.AI._showAddStep = function() {
	let providerOptions = (Formulae.AI.providers || []).map(p =>
		`<option>${Formulae.AI._esc(p.getProviderName())}</option>`
	).join("");
	
	let table = document.createElement("table");
	table.classList.add("bordered");
	table.innerHTML = `
<tr><th colspan=2>Add Connection
<tr><td>Provider<td><select id="ai-provider" size="3">${providerOptions}</select>
<tr><td colspan=2 align=center>
  <button id="ai-back">&#x2190; Back</button>&nbsp;
  <button id="ai-next">Next &#x2192;</button>`;
	
	Formulae.setModal(table);
	
	table.querySelector("#ai-back").onclick = () => Formulae.AI._showMainView();
	table.querySelector("#ai-next").onclick = async () => {
		let providerName = table.querySelector("#ai-provider").value;
		let provider = Formulae.AI.providers?.find(p => p.getProviderName() === providerName);
		if (!provider) return;
		let result = await provider.configure(null, "");
		if (result !== null) {
			const { name, ...params } = result;
			let newConn = {
				id: crypto.randomUUID(),
				name,
				providerName,
				parameters: params
			};
			Formulae.AI.connections.push(newConn);
			if (Formulae.AI.activeConnectionId === null && Formulae.AI.canBeMain(newConn)) {
				Formulae.AI.activeConnectionId = newConn.id;
				Formulae.AI._sessionStarted = false; // the demo connection may have started the session
			}
			Formulae.AI._save();
		}
		Formulae.AI._showMainView();
	};
};

// ─── Initialise ────────────────────────────────────────────────────────────

Formulae.AI._load();

