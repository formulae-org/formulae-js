/*
Fōrmulæ AI provider models.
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

// Token usage of one request, normalized among providers: { input, cached, output }.
// input includes the cached tokens. null when the provider does not report it.
// Gemini usage metadata has the same shape in the REST API and the Firebase SDK.
Formulae.AI.googleUsage = meta => meta ? {
	input:  meta.promptTokenCount ?? 0,
	cached: meta.cachedContentTokenCount ?? 0,
	output: (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0)
} : null;

Formulae.AI.providers = (() => {
	function _audioFormatFromMime(mimeType) {
		const map = {
			"audio/mpeg":  "mp3",
			"audio/mp3":   "mp3",
			"audio/wav":   "wav",
			"audio/wave":  "wav",
			"audio/x-wav": "wav",
			"audio/flac":  "flac",
			"audio/ogg":   "ogg",
			"audio/webm":  "webm",
			"audio/mp4":   "m4a",
			"audio/aac":   "aac",
		};
		return map[mimeType.toLowerCase()] ?? mimeType.split("/")[1];
	}
	
	// The outputs of a connection, a list of "text", "images", "speech" (the
	// Output checkboxes). Each one matches a role: "text" can be Main, "images"
	// the Images connection, "speech" the Speech connection. One checkbox per
	// kind, so new kinds do not multiply the options. Connections saved before
	// had imageOutput ("none", "answer", "images"), or an imageGeneration
	// checkbox (true meant text and images).
	const outputsOf = params => {
		if (Array.isArray(params.outputs)) return params.outputs;
		switch (params.imageOutput ?? (params.imageGeneration ? "answer" : "none")) {
			case "answer": return [ "text", "images" ];
			case "images": return [ "images" ];
			default:       return [ "text" ];
		}
	};
	const has = (params, output) => outputsOf(params).includes(output);

	const blobToDataUrl = blob => new Promise((resolve, reject) => {
		let reader = new FileReader();
		reader.onload = () => resolve(reader.result);
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(blob);
	});

	// The combination decides the endpoint, so only these are accepted:
	// text (chat), text + images (chat with images in the answer), images
	// (the Images API), speech (the speech endpoint). The message for any
	// other, or null.
	const outputsError = outputs => {
		let key = [ "text", "images", "speech" ].filter(o => outputs.includes(o)).join("+");
		if ([ "text", "text+images", "images", "speech" ].includes(key)) return null;
		if (key === "")            return "Select at least one output";
		if (key === "text+speech") return "Text and speech together are not supported yet";
		return "This combination of outputs is not supported. A connection writes text (optionally with images), or only draws images, or only speaks.";
	};

	// The Output row of a configuration form; speech: whether Speech can be
	// chosen (false: shown disabled); fixedText: Text always on (Gemini)
	const outputsRow = (speech, fixedText) => `
<tr><td>Output<td>
  <label><input type="checkbox" id="ai-out-text"${fixedText ? " checked disabled" : ""}> Text</label>&nbsp;
  <label><input type="checkbox" id="ai-out-images"> Images</label>&nbsp;
  <label${speech ? "" : ` title="Not supported yet for this provider"`}><input type="checkbox" id="ai-out-speech"${speech ? "" : " disabled"}> Speech</label><br>
  <small>Text: it can answer (the Main connection). Images: it draws images (in its answers, or as the Images connection). Speech: it speaks (the Speech connection).</small>`;
	const readOutputs = table => [ "text", "images", "speech" ].filter(o => table.querySelector(`#ai-out-${o}`).checked);
	const writeOutputs = (table, outputs) => [ "text", "images", "speech" ].forEach(o => {
		let box = table.querySelector(`#ai-out-${o}`);
		if (!box.disabled) box.checked = outputs.includes(o);
	});

	// Gemini's prebuilt TTS voices. The API has no list of them (an unknown name
	// gets "No matching speaker voice found for name: …"), so they are fixed.
	const GEMINI_VOICES = [
		"Achernar", "Achird", "Algenib", "Algieba", "Alnilam", "Aoede", "Autonoe", "Callirrhoe", "Charon", "Despina",
		"Enceladus", "Erinome", "Fenrir", "Gacrux", "Iapetus", "Kore", "Laomedeia", "Leda", "Orus", "Puck",
		"Pulcherrima", "Rasalgethi", "Sadachbia", "Sadaltager", "Schedar", "Sulafat", "Umbriel", "Vindemiatrix", "Zephyr", "Zubenelgenubi"
	];
	const GEMINI_DEFAULT_VOICE = "Kore";

	// base64 raw 16-bit little-endian mono PCM → base64 WAV
	const pcmToWav = (base64, rate) => {
		let pcm = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
		let bytes = new Uint8Array(44 + pcm.length);
		let view = new DataView(bytes.buffer);
		let ascii = (offset, s) => [ ...s ].forEach((c, i) => bytes[offset + i] = c.charCodeAt(0));
		ascii(0, "RIFF"); view.setUint32(4, 36 + pcm.length, true); ascii(8, "WAVE");
		ascii(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
		view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
		ascii(36, "data"); view.setUint32(40, pcm.length, true);
		bytes.set(pcm, 44);
		let binary = "";
		for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
		return btoa(binary);
	};

	// The size an image generator is asked for. size (Formulae.AI._requestedSize)
	// is { width, height, ratio }, { aspectRatio, ratio }, or null. Image APIs
	// mostly take an aspect ratio, from a fixed list, and a size tier (1K, 2K,
	// 4K) instead of pixels; _fitMedia makes the size exact afterwards.
	const ASPECT_RATIOS = [ "1:1", "2:3", "3:2", "3:4", "4:3", "4:5", "5:4", "9:16", "16:9", "21:9" ];
	const nearestAspectRatio = ratio => {
		let distance = ar => { let [ a, b ] = ar.split(":").map(Number); return Math.abs(Math.log(a / b / ratio)); };
		return ASPECT_RATIOS.reduce((best, ar) => distance(ar) < distance(best) ? ar : best);
	};
	// the tier of the larger side; null for 1K, the default, which is not sent
	// (older models may reject the parameter)
	const imageTier = size => {
		if (!size?.width) return null;
		let side = Math.max(size.width, size.height);
		return side <= 1024 ? null : side <= 2048 ? "2K" : "4K";
	};

	class OpenAICompatibleProvider {
		getProviderName() { return "OpenAI-compatible"; }

		// whether the connection can be the Main connection (write the answer)
		canAnswer(params) {
			return has(params, "text");
		}

		configure(existing, name = "", connId = null) {
			return new Promise(resolve => {
				let table = document.createElement("table");
				table.classList.add("bordered");
				table.innerHTML = `
<tr><th colspan=2>Configure — OpenAI-compatible
<tr><td>Connection name<td><input type="text" id="ai-connName" size=40>
<tr><td>Base URL<td><input type="text" id="ai-baseUrl" size=40 placeholder="https://openrouter.ai/api/v1">
<tr><td>API key<td><input type="password" id="ai-apiKey" size=40>
<tr><td>Model<td><input type="text" id="ai-model" size=40 placeholder="e.g. openai/gpt-4o">
<tr><td>Max tokens<td><input type="number" id="ai-maxTokens" size=10 value="4096">
${outputsRow(true, false)}
<tr id="ai-voiceRow"><td>Voice<td><input type="text" id="ai-voice" size=40 placeholder="the model's default, if it has one">
  <select id="ai-voiceSelect" hidden></select><br>
  <small>Required by some models (e.g. Gemini TTS: Charon, Kore, …). On OpenRouter, a list of the model's voices is shown when it has one.</small>
<tr><td colspan=2 align=center>
  <button id="ai-back">&#x2190; Back</button>&nbsp;
  <button id="ai-save">Save</button>`;
				Formulae.setModal(table);
				table.querySelector("#ai-connName").value = name;
				table.querySelector("#ai-baseUrl").value = existing?.baseUrl || "";
				table.querySelector("#ai-apiKey").value = existing?.apiKey || "";
				table.querySelector("#ai-model").value = existing?.model || "";
				table.querySelector("#ai-maxTokens").value = existing?.maxTokens ?? 4096;
				table.querySelector("#ai-voice").value = existing?.voice || "";
				writeOutputs(table, existing ? outputsOf(existing) : [ "text" ]);

				// Voice: only for speech. With OpenRouter's speech catalog, a
				// drop-down of the model's voices (a text box with suggestions
				// showed none when editing: the browser filters them by the saved
				// voice); otherwise, or when it cannot be read, a text box. The
				// catalog also gives the audio formats (speechFormat, below).
				let speechBox = table.querySelector("#ai-out-speech");
				let voiceRow = table.querySelector("#ai-voiceRow");
				let voiceInput = table.querySelector("#ai-voice");
				let voiceSelect = table.querySelector("#ai-voiceSelect");
				let formats = null; // the model's response formats, when the catalog lists them
				let showVoices = voices => {
					let current = voiceSelect.hidden ? voiceInput.value.trim() : voiceSelect.value;
					if (voices.length === 0) {
						if (!voiceSelect.hidden) voiceInput.value = current;
						voiceSelect.hidden = true;
						voiceInput.hidden = false;
						return;
					}
					let values = voices.includes(current) || current === "" ? voices : [ current, ...voices ];
					voiceSelect.replaceChildren(...[ "", ...values ].map(v => {
						let option = document.createElement("option");
						option.value = v;
						option.textContent = v === "" ? "(the model's default)" : v;
						return option;
					}));
					voiceSelect.value = current;
					voiceSelect.hidden = false;
					voiceInput.hidden = true;
				};
				let loading = 0; // only the latest request applies
				let loadVoices = async () => {
					voiceRow.hidden = !speechBox.checked;
					let baseUrl = table.querySelector("#ai-baseUrl").value.trim().replace(/\/$/, "");
					let model = table.querySelector("#ai-model").value.trim();
					let request = ++loading;
					formats = null;
					if (!speechBox.checked || !model || !baseUrl.startsWith("https://openrouter.ai/")) { showVoices([]); return; }
					let voices = [];
					try {
						let data = await (await fetch(`${baseUrl}/audio/speech/models/${model.split("/").map(encodeURIComponent).join("/")}`)).json();
						let entry = data.data ?? data;
						let parameters = (entry.output_modalities ?? []).find(o => o.type === "speech")?.supported_parameters ?? {};
						voices = Array.isArray(parameters.voice?.values) ? parameters.voice.values : [];
						if (request === loading && Array.isArray(parameters.response_format?.values)) formats = parameters.response_format.values;
					}
					catch (e) { console.info(`AI connections: the voices of ${model} could not be listed (${e.message})`); }
					if (request === loading) showVoices(voices);
				};
				speechBox.onchange = loadVoices;
				table.querySelector("#ai-model").onchange = loadVoices;
				table.querySelector("#ai-baseUrl").onchange = loadVoices;
				loadVoices();

				table.querySelector("#ai-back").onclick = () => resolve(null);
				table.querySelector("#ai-save").onclick = () => {
					let connName = table.querySelector("#ai-connName").value.trim();
					let baseUrl = table.querySelector("#ai-baseUrl").value.trim().replace(/\/$/, "");
					let apiKey = table.querySelector("#ai-apiKey").value.trim();
					let model = table.querySelector("#ai-model").value.trim();
					let maxTokens = parseInt(table.querySelector("#ai-maxTokens").value) || 4096;
					let outputs = readOutputs(table);
					let voice = (voiceSelect.hidden ? voiceInput.value : voiceSelect.value).trim();
					if (!connName) { alert("Connection name is required"); return; }
					if (Formulae.AI.connections.some(c => c.id !== connId && c.name === connName)) { alert("A connection with this name already exists"); return; }
					if (!baseUrl) { alert("Base URL is required"); return; }
					if (!apiKey)  { alert("API key is required"); return; }
					if (!model)   { alert("Model is required"); return; }
					let error = outputsError(outputs);
					if (error)    { alert(error); return; }
					let params = { name: connName, baseUrl, apiKey, model, maxTokens, outputs };
					if (outputs.includes("speech") && voice) params.voice = voice;
					// the format to ask for: MP3 (smaller) when the model has it or
					// its formats are unknown, else WAV (Gemini TTS: pcm, wav)
					if (outputs.includes("speech") && formats && !formats.includes("mp3") && formats.includes("wav")) params.speechFormat = "wav";
					resolve(params);
				};
			});
		}
		
		async onStart(params, primer) {}
		
		// Content of a user message: the XML text, preceded by its media, if any
		_userContent(xml, mediaMap) {
			if (!mediaMap || Object.keys(mediaMap).length === 0) return xml;

			let content = [];
			for (let [ref, media] of Object.entries(mediaMap)) {
				content.push({ type: "text", text: `[MediaRef: ${ref}]` });
				if (media.format.startsWith("image/")) {
					content.push({ type: "image_url", image_url: { url: `data:${media.format};base64,${media.data}` } });
				}
				else if (media.format.startsWith("audio/")) {
					content.push({ type: "input_audio", input_audio: { data: media.data, format: _audioFormatFromMime(media.format) } });
				}
			}
			content.push({ type: "text", text: xml });
			return content;
		}

		_headers(params) {
			let headers = {
				"Content-Type"  : "application/json",
				"Authorization" : `Bearer ${params.apiKey}`
			};
			// OpenRouter only: other servers may not allow these headers in CORS preflight
			if (params.baseUrl.startsWith("https://openrouter.ai/")) {
				headers["HTTP-Referer"]       = "https://formulae.org"; // Optional. Site URL for rankings on openrouter.ai.
				headers["X-OpenRouter-Title"] = "Formulae";             // Optional. Site title for rankings on openrouter.ai. Header values must be ISO-8859-1, so no "ō"
				headers["X-OpenRouter-Categories"] = "programming-app,general-chat"; // Optional. At most 2 per request, from OpenRouter's fixed list
			}
			return headers;
		}

		// POST to /chat/completions; image output (OpenRouter's "modalities") only
		// when the connection outputs text and images
		async _chat(params, messages, controller, extra = {}) {
			let body = { model: params.model, messages, stream: false, max_tokens: params.maxTokens, ...extra };
			if (has(params, "text") && has(params, "images")) body.modalities = ["image", "text"];
			const response = await fetch(params.baseUrl + "/chat/completions", {
				signal: controller.signal,
				method: "POST",
				headers: this._headers(params),
				body: JSON.stringify(body)
			});
			const data = await response.json();
			console.log(data);
			if (data.error) {
				const msg = typeof data.error === 'string' ? data.error : (data.error.message ?? JSON.stringify(data.error));
				throw new Error(msg);
			}
			return data;
		}

		// Generated images of an answer (OpenRouter: message.images[].image_url.url,
		// a data: URL in the tests of 2026-12-13; the spec also allows a plain URL)
		async _images(message, controller) {
			let images = [];
			for (let item of message.images ?? []) {
				let url = item.image_url?.url ?? "";
				let m = url.match(/^data:([^;,]+);base64,(.*)$/s);
				if (m) {
					images.push({ data: m[2], format: m[1] });
				}
				else if (/^https?:/.test(url)) {
					try {
						let blob = await (await fetch(url, { signal: controller.signal })).blob();
						let dataUrl = await new Promise((resolve, reject) => {
							let reader = new FileReader();
							reader.onload = () => resolve(reader.result);
							reader.onerror = () => reject(reader.error);
							reader.readAsDataURL(blob);
						});
						images.push({ data: dataUrl.slice(dataUrl.indexOf(",") + 1), format: blob.type || "image/png" });
					}
					catch (e) { console.warn(`AI response: generated image could not be downloaded (${e.message})`); }
				}
			}
			return images;
		}

		_usage(u) {
			// prompt caching, when the server has it, is automatic
			return u ? {
				input:  u.prompt_tokens ?? 0,
				cached: u.prompt_tokens_details?.cached_tokens ?? 0,
				output: u.completion_tokens ?? 0
			} : null;
		}

		async onPrompt(params, primer, xml, mediaMap, controller, history = []) {
			if (!this.canAnswer(params)) throw new Error("This connection does not write text (its Output has no Text), so it cannot be the Main connection. Select it as the Images or Speech connection instead.");
			let userContent = this._userContent(xml, mediaMap);

			console.log(userContent);

			const data = await this._chat(params, [
				{ role: "system", content: primer      },
				// media only in user turns; the "media" field itself is not sent
				...history.map(t => ({ role: t.role, content: t.media ? this._userContent(t.content, t.media) : t.content })),
				{ role: "user",   content: userContent }
			], controller);

			const message = data.choices[0].message;
			let responseMediaMap = {};
			(await this._images(message, controller)).forEach((media, i) => responseMediaMap[`gen-${i}`] = media);

			return {
				// null when the answer is only images
				responseXml: message.content ?? "",
				// cut off at max_tokens (reasoning counts toward it)
				truncated: data.choices[0].finish_reason === "length",
				responseMediaMap,
				model: data.model ?? params.model,
				// reasoning is not standardized among OpenAI-compatible servers
				reasoning: message.reasoning_content ?? message.reasoning ?? null,
				usage: this._usage(data.usage)
			};
		}

		// Generates one image from the Prompt attribute of a gen-N placeholder
		// left without media: a plain chat request, no primer, no history. On
		// OpenRouter's Gemini image models the answer with the primer drew
		// nothing in 6 of 6 tries; the plain request drew 2 of 2
		// (poc/image_converse_openrouter.js, 2026-12-13).
		canGenerateMedia(params, kind) {
			return (kind === "image" && has(params, "images")) || (kind === "speech" && has(params, "speech"));
		}

		// request: { prompt, sources, size, text }.
		// Images: prompt is the text for the generator; sources: [{ ref, data,
		// format }], the image to edit first, then references; with several,
		// each is labelled with its MediaRef (the prompt names them). size: a
		// shape only goes as image_config.aspect_ratio; a size in pixels only as
		// text, already in the prompt (see the Gemini provider; OpenRouter chat
		// not benched).
		// Speech: text is the words, prompt the delivery (see _speechApi).
		async onGenerateMedia(params, kind, request, controller) {
			if (!this.canGenerateMedia(params, kind)) throw new Error(`Cannot generate ${kind}`);
			if (kind === "speech") return this._speechApi(params, request, controller);
			let { prompt, sources = [], size = null } = request;
			if (!has(params, "text")) return this._imagesApi(params, prompt, controller, sources, size);
			let content = sources.length === 0 ? prompt : [
				...sources.flatMap(s => [
					...(sources.length > 1 ? [ { type: "text", text: `[MediaRef: ${s.ref}]` } ] : []),
					{ type: "image_url", image_url: { url: `data:${s.format};base64,${s.data}` } }
				]),
				{ type: "text", text: prompt }
			];
			let extra = {};
			if (size && !size.width) extra.image_config = { aspect_ratio: nearestAspectRatio(size.ratio) };
			const data = await this._chat(params, [{ role: "user", content }], controller, extra);
			let images = await this._images(data.choices?.[0]?.message ?? {}, controller);
			return { media: images[0] ?? null, usage: this._usage(data.usage) };
		}

		// Speech (POST /audio/speech, OpenAI's speech API, also OpenRouter's):
		// input is the exact words (Text), instructions the delivery (Prompt:
		// who speaks and how, speed included), voice the connection's. The
		// response is the audio itself; its Content-Type is the format. MP3 is
		// asked for (about 15 KB per second); a model that rejects it (Gemini
		// TTS: WAV only, about 47 KB per second) is asked again for WAV.
		// poc/tts_openrouter.js, 2026-12-27: Gemini TTS followed the delivery
		// well (a slow, sad reading: 7.4 s became 11.8 s); Fish S3 partly; Fish
		// S2.1 ignored it. No usage in the response: count only.
		// The format comes from the connection (speechFormat, from OpenRouter's
		// catalog when it was saved); for connections saved before, a model
		// that rejected MP3 is asked for WAV directly for the rest of the
		// session (_wavModels).
		// Sound cues in the words ("[laugh]"): when the delivery describes the
		// same sounds too, extra ones appear; a sentence added to the delivery
		// prevents it on Fish S3 (poc/tts_cue_guard.js, 2027-01-01: exact
		// clips 3/6 → 6/6; no effect on Gemini TTS, no harm either).
		async _speechApi(params, request, controller) {
			let modelKey = `${params.baseUrl} ${params.model}`;
			let format = params.speechFormat ?? (this._wavModels?.has(modelKey) ? "wav" : "mp3");
			let body = { model: params.model, input: request.text, response_format: format };
			if (request.prompt) {
				body.instructions = request.prompt;
				if (/\[[^\]\n]+\]/.test(request.text))
					body.instructions = `${request.prompt.replace(/[\s.]*$/, "")}. Make only the sounds marked in square brackets in the text, exactly where they are marked, and no others.`;
			}
			if (params.voice)   body.voice = params.voice;
			const post = body => fetch(params.baseUrl + "/audio/speech", {
				signal: controller.signal,
				method: "POST",
				headers: this._headers(params),
				body: JSON.stringify(body)
			});
			const errorOf = async response => {
				let type = response.headers.get("Content-Type") ?? "";
				if (response.ok && !type.startsWith("application/json") && !type.startsWith("text/")) return null;
				let text = await response.text();
				try {
					let data = JSON.parse(text);
					let e = data.error ?? data;
					return typeof e === "string" ? e : (e.message ?? JSON.stringify(e));
				}
				catch { return `HTTP ${response.status}: ${text.slice(0, 200)}`; }
			};
			let response = await post(body);
			let error = await errorOf(response);
			if (error && format === "mp3") {
				console.info(`AI speech: MP3 rejected (${error}), retried with WAV`);
				response = await post({ ...body, response_format: "wav" });
				error = await errorOf(response);
				if (!error) (this._wavModels ??= new Set()).add(modelKey);
			}
			if (error) throw new Error(error);
			let blob = await response.blob();
			let mime = (response.headers.get("Content-Type") ?? "audio/mpeg").split(";")[0].trim();
			let dataUrl = await blobToDataUrl(blob);
			return { media: { data: dataUrl.slice(dataUrl.indexOf(",") + 1), format: mime }, usage: null };
		}

		// OpenRouter's Images API (POST /images), for image-only models
		// (poc/images_api_openrouter.js, 2026-12-25: meta/muse-image-2, new images
		// and edits with one or three sources, WebP output). input_references is a
		// plain list of images, with no text between them, so the MediaRef labels
		// become one line at the start of the prompt.
		//
		// A size in pixels is sent as size="WxH" (Muse Image 2 honored it
		// exactly, poc/image_size.js, 2026-12-26); since some providers reject
		// pixels, a rejected request is retried once with aspect_ratio and
		// resolution. A shape only is sent as aspect_ratio.
		async _imagesApi(params, prompt, controller, sources, size = null) {
			let body = { model: params.model, prompt };
			if (sources.length > 0) {
				body.input_references = sources.map(s => ({ type: "image_url", image_url: { url: `data:${s.format};base64,${s.data}` } }));
				if (sources.length > 1) body.prompt = `The images are, in order: ${sources.map(s => s.ref).join(", ")}. ${prompt}`;
			}
			if (size?.width) body.size = `${size.width}x${size.height}`;
			else if (size)   body.aspect_ratio = nearestAspectRatio(size.ratio);
			const post = async body => {
				const response = await fetch(params.baseUrl + "/images", {
					signal: controller.signal,
					method: "POST",
					headers: this._headers(params),
					body: JSON.stringify(body)
				});
				return response.json();
			};
			let data = await post(body);
			if (data.error && body.size) {
				console.info(`AI images: size ${body.size} rejected (${data.error.message ?? data.error}), retried with aspect_ratio`);
				let { size: _, ...rest } = body;
				rest.aspect_ratio = nearestAspectRatio(size.ratio);
				rest.resolution = imageTier(size) ?? "1K";
				data = await post(rest);
			}
			if (data.error) {
				const msg = typeof data.error === 'string' ? data.error : (data.error.message ?? JSON.stringify(data.error));
				throw new Error(msg);
			}
			let item = data.data?.[0];
			let media = null;
			if (item?.b64_json) {
				media = { data: item.b64_json, format: item.media_type ?? "image/png" };
			}
			else if (item?.url) {
				let [ downloaded ] = await this._images({ images: [ { image_url: { url: item.url } } ] }, controller);
				media = downloaded ?? null;
			}
			let usage = this._usage(data.usage);
			if (usage && data.usage.cost != null) usage.cost = data.usage.cost;
			return { media, usage };
		}
	}
	
	class AnthropicProvider {
		getProviderName() { return "Anthropic"; }
		
		configure(existing, name = "", connId = null) {
			return new Promise(resolve => {
				let table = document.createElement("table");
				table.classList.add("bordered");
				table.innerHTML = `
<tr><th colspan=2>Configure — Anthropic
<tr><td>Connection name<td><input type="text" id="ai-connName" size=40>
<tr><td>API key<td><input type="password" id="ai-apiKey" size=40>
<tr><td>Model<td>
  <input type="text" id="ai-model" size=40 list="ai-anthropic-models" placeholder="e.g. claude-sonnet-5-5">
  <datalist id="ai-anthropic-models">
    <option value="claude-fable-5-2">
    <option value="claude-opus-5-5">
    <option value="claude-sonnet-5-5">
    <option value="claude-haiku-5-5">
  </datalist>
<tr><td>Max tokens<td><input type="number" id="ai-maxTokens" size=10 value="4096">
<tr><td colspan=2 align=center>
  <button id="ai-back">&#x2190; Back</button>&nbsp;
  <button id="ai-save">Save</button>`;
				Formulae.setModal(table);
				table.querySelector("#ai-connName").value = name;
				table.querySelector("#ai-apiKey").value    = existing?.apiKey    || "";
				table.querySelector("#ai-model").value     = existing?.model     || "claude-sonnet-5-5";
				table.querySelector("#ai-maxTokens").value = existing?.maxTokens ?? 4096;
				table.querySelector("#ai-back").onclick = () => resolve(null);
				table.querySelector("#ai-save").onclick = () => {
					let connName  = table.querySelector("#ai-connName").value.trim();
					let apiKey    = table.querySelector("#ai-apiKey").value.trim();
					let model     = table.querySelector("#ai-model").value.trim();
					let maxTokens = parseInt(table.querySelector("#ai-maxTokens").value) || 4096;
					if (!connName) { alert("Connection name is required"); return; }
					if (Formulae.AI.connections.some(c => c.id !== connId && c.name === connName)) { alert("A connection with this name already exists"); return; }
					if (!apiKey) { alert("API key is required"); return; }
					if (!model)  { alert("Model is required"); return; }
					resolve({ name: connName, apiKey, model, maxTokens });
				};
			});
		}
		
		async onStart(params, primer) {}
		
		// Content of a user message: the XML text, preceded by its media, if any
		_userContent(xml, mediaMap) {
			if (!mediaMap || Object.keys(mediaMap).length === 0) return xml;

			for (let media of Object.values(mediaMap)) {
				if (!media.format.startsWith("image/")) {
					throw new Error(`This Anthropic connection does not support ${media.format} input -- the Messages API has no audio-input capability. Use an OpenAI-compatible or Google connection instead.`);
				}
			}

			let content = [];
			for (let [ref, media] of Object.entries(mediaMap)) {
				content.push({ type: "text", text: `[MediaRef: ${ref}]` });
				content.push({
					type:   "image",
					source: { type: "base64", media_type: media.format, data: media.data }
				});
			}
			content.push({ type: "text", text: xml });
			return content;
		}

		async onPrompt(params, primer, xml, mediaMap, controller, history = []) {
			let userContent = this._userContent(xml, mediaMap);
			// media only in user turns; the "media" field itself is not sent
			let messages = history.map(t => ({ role: t.role, content: t.media ? this._userContent(t.content, t.media) : t.content }));

			const response = await fetch("https://api.anthropic.com/v1/messages", {
				signal: controller.signal,
				method: "POST",
				headers: {
					"Content-Type":      "application/json",
					"x-api-key":         params.apiKey,
					"anthropic-version": "2023-06-01",
					// Required for CORS: calls from a web page are refused without it.
					// The key is the user's own, kept in their browser, as for the other providers.
					"anthropic-dangerous-direct-browser-access": "true"
				},
				// Prompt caching: an explicit breakpoint at the end of the primer, the
				// shared part of every request, plus automatic caching (top-level
				// cache_control) for the growing conversation. Both 5-minute TTL.
				body: JSON.stringify({
					model:         params.model,
					system:        [{ type: "text", text: primer, cache_control: { type: "ephemeral" } }],
					messages:      [...messages, { role: "user", content: userContent }],
					max_tokens:    params.maxTokens,
					cache_control: { type: "ephemeral" }
				})
			});
			
			const data = await response.json();
			if (data.error) {
				const msg = typeof data.error === 'string' ? data.error : (data.error.message ?? JSON.stringify(data.error));
				throw new Error(msg);
			}
			// The answer is not necessarily the first block: thinking blocks precede it
			const blocks = data.content ?? [];
			const thinking = blocks.filter(b => b.type === "thinking" && b.thinking).map(b => b.thinking);
			const u = data.usage;
			return {
				responseXml: blocks.filter(b => b.type === "text").map(b => b.text).join(""),
				truncated: data.stop_reason === "max_tokens",
				responseMediaMap: {},
				model: data.model ?? params.model,
				reasoning: thinking.length > 0 ? thinking.join("\n\n") : null,
				// input_tokens is only the part after the last cache breakpoint
				usage: u ? {
					input:  (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
					cached: u.cache_read_input_tokens ?? 0,
					output: u.output_tokens ?? 0
				} : null
			};
		}
	}
	
	class GoogleProvider {
		getProviderName() { return "Google (Gemini)"; }

		// whether the connection can be the Main connection (write the answer)
		canAnswer(params) {
			return has(params, "text");
		}

		configure(existing, name = "", connId = null) {
			return new Promise(resolve => {
				let table = document.createElement("table");
				table.classList.add("bordered");
				table.innerHTML = `
<tr><th colspan=2>Configure — Google (Gemini)
<tr><td>Connection name<td><input type="text" id="ai-connName" size=40>
<tr><td>API key<td><input type="password" id="ai-apiKey" size=40>
<tr><td>Model<td>
  <input type="text" id="ai-model" size=40 list="ai-gemini-models" placeholder="e.g. gemini-3.8-flash">
  <datalist id="ai-gemini-models">
    <option value="gemini-3.8-flash">
    <option value="gemini-3.6-flash">
    <option value="gemini-3.5-flash-lite">
    <option value="gemini-3.1-pro-preview">
    <option value="gemini-nano-banana-3">
    <option value="gemini-nano-banana-2.1">
    <option value="gemini-3.1-flash-image">
    <option value="gemini-3.1-flash-lite-image">
    <option value="gemini-3-pro-image">
    <option value="gemini-3.8-flash-tts">
  </datalist>
${outputsRow(true, false)}
<tr><td><td><small>Images requires an image model, e.g. gemini-nano-banana-3. Speech requires a TTS model, e.g. gemini-3.8-flash-tts.</small>
<tr id="ai-voiceRow"><td>Voice<td><input type="text" id="ai-voice" size=40 list="ai-gemini-voices" placeholder="${GEMINI_DEFAULT_VOICE}, if empty">
  <datalist id="ai-gemini-voices">${GEMINI_VOICES.map(v => `<option value="${v}">`).join("")}</datalist>
<tr><td colspan=2 align=center>
  <button id="ai-back">&#x2190; Back</button>&nbsp;
  <button id="ai-save">Save</button>`;
				Formulae.setModal(table);
				table.querySelector("#ai-connName").value = name;
				table.querySelector("#ai-apiKey").value = existing?.apiKey || "";
				table.querySelector("#ai-model").value = existing?.model || "gemini-3.8-flash";
				table.querySelector("#ai-voice").value = existing?.voice || "";
				writeOutputs(table, existing ? outputsOf(existing) : [ "text" ]);
				let speechBox = table.querySelector("#ai-out-speech");
				let voiceRow = table.querySelector("#ai-voiceRow");
				speechBox.onchange = () => voiceRow.hidden = !speechBox.checked;
				speechBox.onchange();
				table.querySelector("#ai-back").onclick = () => resolve(null);
				table.querySelector("#ai-save").onclick = () => {
					let connName = table.querySelector("#ai-connName").value.trim();
					let apiKey = table.querySelector("#ai-apiKey").value.trim();
					let model  = table.querySelector("#ai-model").value.trim();
					let outputs = readOutputs(table);
					let voice = table.querySelector("#ai-voice").value.trim();
					if (!connName) { alert("Connection name is required"); return; }
					if (Formulae.AI.connections.some(c => c.id !== connId && c.name === connName)) { alert("A connection with this name already exists"); return; }
					if (!apiKey) { alert("API key is required"); return; }
					if (!model)  { alert("Model is required"); return; }
					// Images alone: Gemini image models also write text, and the
					// Images API is OpenRouter's, so it means text and images here
					let error = outputs.join("+") === "images" ? "Images alone is not available for Google connections; check Text and Images" : outputsError(outputs);
					if (error)   { alert(error); return; }
					let params = { name: connName, apiKey, model, outputs };
					if (outputs.includes("speech") && voice) params.voice = voice;
					resolve(params);
				};
			});
		}
		
		// No explicit context cache (cachedContents): it is not available on
		// free-tier keys ("TotalCachedContentStorageTokensPerModelFreeTier ...
		// limit=0"), has a storage cost, and expires. Gemini caches a repeated
		// prefix implicitly (primer, then the conversation) at no storage cost.
		async onStart(params, primer) {}

		async onPrompt(params, primer, xml, mediaMap, controller, history = []) {
			if (!this.canAnswer(params)) throw new Error("This connection does not write text (its Output has no Text), so it cannot be the Main connection. Select it as the Speech connection instead.");
			// Parts of a user message: the XML text, preceded by its media, if any
			let userParts = (text, mediaMap) => {
				let parts = [];
				for (let [ref, media] of Object.entries(mediaMap ?? {})) {
					parts.push({ text: `[MediaRef: ${ref}]` });
					parts.push({ inline_data: { mime_type: media.format, data: media.data } });
				}
				parts.push({ text });
				return parts;
			};

			const body = {
				contents: [
					...history.map(t => ({ role: t.role === "assistant" ? "model" : t.role, parts: userParts(t.content, t.media) })),
					{ role: "user", parts: userParts(xml, mediaMap) }
				]
			};
			
			if (has(params, "images")) {
				body.generationConfig = { responseModalities: ["TEXT", "IMAGE"] };
			}
			
			body.system_instruction = { parts: [{ text: primer }] };
			
			console.log("body");
			console.log(body);
			
			const response = await fetch(
				`https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent?key=${params.apiKey}`,
				{
					signal: controller.signal,
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(body)
				}
			);
			const data = await response.json();
			console.log("data");
			console.log(data);
			if (data.error) throw new Error(data.error.message);
			
			// a cut-off answer may come with no content at all
			let responseParts = data.candidates[0].content?.parts ?? [];
			let xmlParts = [], thoughtParts = [], responseMediaMap = {}, genIdx = 0;
			for (let part of responseParts) {
				if (part.thought) { // thought summary or interim image, not part of the answer
					if (part.text) thoughtParts.push(part.text);
				}
				else if (part.text) {
					xmlParts.push(part.text);
				}
				else if (part.inlineData) {
					responseMediaMap[`gen-${genIdx++}`] = {
						data:   part.inlineData.data,
						format: part.inlineData.mimeType // the REST response is camelCase
					};
				}
			}
			return {
				responseXml: xmlParts.join(""),
				truncated: data.candidates[0].finishReason === "MAX_TOKENS",
				responseMediaMap,
				model: data.modelVersion ?? params.model,
				reasoning: thoughtParts.length > 0 ? thoughtParts.join("\n\n") : null,
				usage: Formulae.AI.googleUsage(data.usageMetadata)
			};
		}

		// Generates one media item from a self-contained prompt (the Prompt
		// attribute of a gen-N placeholder left without media). A plain request:
		// no primer, no history. With the primer, image models often write the
		// XML and draw nothing; a plain request draws reliably (poc test bench,
		// image_converse_google.js). Images from an image model, speech from a
		// TTS model (_speech).
		canGenerateMedia(params, kind) {
			return (kind === "image" && has(params, "images")) || (kind === "speech" && has(params, "speech"));
		}

		// sources: [{ ref, data, format }], the image to edit first, then references;
		// with several, each is labelled with its MediaRef (the prompt names them).
		// size: a shape only goes as imageConfig.aspectRatio; a size in pixels
		// only as text, already in the prompt, with no imageConfig, which
		// overrides the text (poc/image_size.js, 2026-12-26,
		// gemini-nano-banana-3: "must be 800 × 600 pixels" alone gave 800 × 600;
		// with aspectRatio 4:3 it gave 1152 × 864)
		async onGenerateMedia(params, kind, request, controller) {
			if (!this.canGenerateMedia(params, kind)) throw new Error(`Cannot generate ${kind}`);
			if (kind === "speech") return this._speech(params, request, controller);
			let { prompt, sources = [], size = null } = request;
			let generationConfig = { responseModalities: ["TEXT", "IMAGE"] };
			if (size && !size.width) generationConfig.imageConfig = { aspectRatio: nearestAspectRatio(size.ratio) };
			let parts = [
				...sources.flatMap(s => [
					...(sources.length > 1 ? [ { text: `[MediaRef: ${s.ref}]` } ] : []),
					{ inline_data: { mime_type: s.format, data: s.data } }
				]),
				{ text: prompt }
			];
			const response = await fetch(
				`https://generativelanguage.googleapis.com/v1beta/models/${params.model}:generateContent?key=${params.apiKey}`,
				{
					signal: controller.signal,
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						contents: [{ role: "user", parts }],
						generationConfig
					})
				}
			);
			const data = await response.json();
			if (data.error) throw new Error(data.error.message);
			let part = (data.candidates?.[0]?.content?.parts ?? []).find(p => p.inlineData && !p.thought);
			return {
				media: part ? { data: part.inlineData.data, format: part.inlineData.mimeType } : null,
				usage: Formulae.AI.googleUsage(data.usageMetadata)
			};
		}

		// Native Gemini text-to-speech, through the Interactions API
		// (POST v1beta/interactions, aistudio.google.com/docs/speech-generation):
		// the words are a verbatim transcript, the delivery a separate style
		// (a speech_metadata annotation). generateContent has no such field:
		// the delivery had to go in the text, and was read aloud about half
		// the time, in brackets, as tags, or as instructions (a system
		// instruction is refused). poc/tts_google_style.js, 2026-12-29:
		// 30 of 30 clips with the words only, the style followed (a sad,
		// slow reading: 7.2 s became 11.9 s), inline <sigh> performed.
		// The answer is a WAV file; raw PCM ("audio/L16;…;rate=24000") gets
		// a WAV header.
		async _speech(params, request, controller) {
			let item = { type: "text", text: request.text };
			if (request.prompt) item.annotations = [ { type: "speech_metadata", style: request.prompt } ];
			let body = {
				model: params.model,
				input: [ { type: "user_input", content: [ item ] } ],
				response_format: { type: "audio" }
			};
			// a style needs a voice ("Request contains an invalid argument"
			// without one; "Missing voice in speech_config" with [{}]): Kore,
			// the voice of Google's examples, when none is set
			let voice = params.voice || (request.prompt ? GEMINI_DEFAULT_VOICE : null);
			if (voice) body.generation_config = { speech_config: [ { voice } ] };
			const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
				signal: controller.signal,
				method: "POST",
				headers: { "Content-Type": "application/json", "x-goog-api-key": params.apiKey },
				body: JSON.stringify(body)
			});
			const data = await response.json();
			if (data.error) throw new Error(data.error.message);
			let audio = (data.steps ?? []).flatMap(s => s.content ?? []).find(c => c.type === "audio" && c.data);
			let media = null;
			if (audio) {
				let mime = audio.mime_type ?? "audio/wav";
				media = /^audio\/(L16|pcm)/i.test(mime)
					? { data: pcmToWav(audio.data, Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000)), format: "audio/wav" }
					: { data: audio.data, format: mime.split(";")[0].trim() };
			}
			let u = data.usage;
			return {
				media,
				usage: u ? { input: u.total_input_tokens ?? 0, cached: u.total_cached_tokens ?? 0, output: u.total_output_tokens ?? 0 } : null
			};
		}
	}

	return [
		new OpenAICompatibleProvider(),
		new AnthropicProvider(),
		new GoogleProvider()
	];
})();

// Built-in demo connection, used when the user has configured no connection
// of their own. It calls Gemini through Firebase AI Logic, which keeps the
// Gemini key on Google's servers; App Check (Google Cloud Fraud Defense,
// formerly reCAPTCHA Enterprise) keeps other sites
// from spending the shared free quota. Not listed in Formulae.AI.providers, so
// it is never offered in the "Add connection" dialog.

Formulae.AI.demoProvider = (() => {
	const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/13.0.0";

	// Public identifiers of the "Formulae web" app in the formulae-org project, not secrets
	const FIREBASE_CONFIG = {
		apiKey:            "AIzaSyAltjHdvVX6K7sHM1cywEjA44VKCnpBVTw",
		authDomain:        "formulae-org.firebaseapp.com",
		projectId:         "formulae-org",
		storageBucket:     "formulae-org.firebasestorage.app",
		messagingSenderId: "857655120060",
		appId:             "1:857655120060:web:32cad943cfbc09d1cb40b9"
	};

	// Fraud Defense (reCAPTCHA Enterprise) site key registered in Firebase console → App Check
	// (a native key; the earlier legacy key 6LdiTgou… failed App Check's assessment with "App attestation failed")
	const RECAPTCHA_SITE_KEY = "6LegmxUuAAAAABxrxPlB0mddWpFY2pmjMb2yUk6T";

	// Tried in order, moving to the next one on "high demand" or an exhausted
	// quota (free-tier limits are per model). gemini-3.8-flash was dropped
	// (2026-11-07): on the free tier it mostly failed with "high demand" or
	// deadline errors, while gemini-3.1-flash-lite answered in seconds
	const MODELS = [ "gemini-3.1-flash-lite", "gemini-3.5-flash-lite" ];

	// Thinking over the ~30k-token primer made answers take minutes and hit server deadlines
	const GENERATION_CONFIG = { thinkingConfig: { thinkingLevel: "LOW" } };

	const SETTINGS_HINT = "To keep conversing, connect your own AI model in Settings → AI connections.";

	const isHighDemand = e => /high demand|overloaded|unavailable/i.test(e.message);
	const isDeadline   = e => /deadline|timed? ?out|has expired/i.test(e.message);
	const isQuota      = e => /quota|429|exhausted/i.test(e.message);

	class DemoProvider {
		constructor() {
			this._ai = null;
			this._models = new Map();
		}

		getProviderName() { return "Demo (Google Gemini, free)"; }

		async _getModel(name, primer) {
			if (this._models.has(name)) return this._models.get(name);

			// Kept as a promise, so concurrent prompts don't initialize the app twice
			this._ai ??= this._initAI();
			const ai = await this._ai;
			if (this._models.has(name)) return this._models.get(name);
			const { getGenerativeModel } = await import(`${FIREBASE_SDK}/firebase-ai.js`);

			const model = getGenerativeModel(ai, { model: name, systemInstruction: primer, generationConfig: GENERATION_CONFIG });
			this._models.set(name, model);
			return model;
		}

		async _initAI() {
			const { initializeApp } = await import(`${FIREBASE_SDK}/firebase-app.js`);
			const { initializeAppCheck, ReCaptchaEnterpriseProvider } = await import(`${FIREBASE_SDK}/firebase-app-check.js`);
			const { getAI, GoogleAIBackend } = await import(`${FIREBASE_SDK}/firebase-ai.js`);

			const app = initializeApp(FIREBASE_CONFIG, "formulae-demo-ai");

			if (RECAPTCHA_SITE_KEY) {
				// On a local server, App Check prints a debug token to the console, to be registered in the Firebase console
				if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
					self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
				}
				initializeAppCheck(app, {
					provider: new ReCaptchaEnterpriseProvider(RECAPTCHA_SITE_KEY),
					isTokenAutoRefreshEnabled: true
				});
			}

			return getAI(app, { backend: new GoogleAIBackend() });
		}

		async onStart(params, primer) {}

		async onPrompt(params, primer, xml, mediaMap, controller, history = []) {
			// Parts of a user message: the XML text, preceded by its media, if any
			let userParts = (text, mediaMap) => {
				let parts = [];
				for (let [ref, media] of Object.entries(mediaMap ?? {})) {
					parts.push({ text: `[MediaRef: ${ref}]` });
					parts.push({ inlineData: { mimeType: media.format, data: media.data } });
				}
				parts.push({ text });
				return parts;
			};

			const request = {
				contents: [
					...history.map(t => ({ role: t.role === "assistant" ? "model" : t.role, parts: userParts(t.content, t.media) })),
					{ role: "user", parts: userParts(xml, mediaMap) }
				]
			};

			for (let i = 0; ; ++i) {
				const model = await this._getModel(MODELS[i], primer);
				const start = performance.now();
				try {
					const result = await model.generateContent(request, { signal: controller.signal });
					console.info(`Demo AI: answered by ${MODELS[i]} in ${((performance.now() - start) / 1000).toFixed(1)} s`);
					return {
						responseXml: result.response.text(),
						truncated: result.response.candidates?.[0]?.finishReason === "MAX_TOKENS",
						responseMediaMap: {},
						model: MODELS[i],
						reasoning: null,
						usage: Formulae.AI.googleUsage(result.response.usageMetadata)
					};
				}
				catch (e) {
					console.info(`Demo AI: ${MODELS[i]} failed after ${((performance.now() - start) / 1000).toFixed(1)} s: ${e.message}`);
					if (controller.signal.aborted) throw e;

					if ((isHighDemand(e) || isQuota(e)) && i + 1 < MODELS.length) continue;

					if (isQuota(e)) {
						throw new Error(`The free demo AI has reached its usage limit for now. ${SETTINGS_HINT}`);
					}
					if (isHighDemand(e)) {
						throw new Error(`The free demo AI is busy right now, because many people are using it. Please try again in a few minutes. ${SETTINGS_HINT}`);
					}
					if (/app ?check/i.test(e.message)) {
						throw new Error(`The free demo AI could not verify this browser, so it is not available right now. Please try again later. ${SETTINGS_HINT}`);
					}
					if (isDeadline(e)) {
						throw new Error(`The free demo AI took too long to answer, probably because many people are using it. Please try again. ${SETTINGS_HINT}`);
					}
					throw e;
				}
			}
		}
	}

	return new DemoProvider();
})();

