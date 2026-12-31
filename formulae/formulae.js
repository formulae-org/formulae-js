/*
Fōrmulæ main library.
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

class Formulae {}

Formulae.scriptAtStart = true;
Formulae.timeZone = null;
Formulae.fontSize = null;
Formulae.ltr = true;
Formulae.readMode = true;
Formulae.parameters = new URL(window.location.href).searchParams;
//Formulae.pathName = new URL(window.location.href).pathname;
Formulae.isCompute = false;

Formulae.remoteServers = [ "https://server.formulae.org" ];
Formulae.localServer = "http://localhost:8001";
Formulae.serverType = 0; // 0 - browser, 1 - local, 2 - remote

Formulae.clipboard = ""
Formulae.fileName = null;
Formulae.fileTitle = null;
Formulae.lastWidth = 0; // for dragging

Formulae.main = null;
Formulae.menu = null;
Formulae.modal = null;
Formulae.modalContent = null;
Formulae.s_info = null
Formulae.h_info = null

Formulae.lastResult   = null;
Formulae.hExpression  = null;
Formulae.hHandler     = null;
Formulae.sExpression  = null;
Formulae.sHandler     = null;
Formulae.handlers     = [];

Formulae.ROW_INPUT      = 0;
Formulae.ROW_OUTPUT     = 1;
Formulae.ROW_PERSISTENT = 2;
Formulae.ROW_EXPORT     = 3;

Formulae.NON_WHITE_BACKGROUND = "rgb(223, 255, 255)"; // "Non-white" background for Save as image

Formulae.classesMap    = new Map(); // map from tag to expression
Formulae.actionMap     = new Map(); // map from tag to action
Formulae.moduleNameMap = new Map(); // map from tag to module name

Formulae.PackageInfo = class {
	constructor(description, required, commonRequired) {
		this.description = description;
		this.required = required;
		this.commonRequired = commonRequired;
		
		this.messages = null;
		this.common = null;
		
		this.classExpression = null;
		this.classEdition = null;
		this.classReduction = null;
		
		this.reducersSet = false;
	}
};

Formulae.packages = new Map(); // Map from package name to package info — populated at startup from packages.json

///////////////
// functions //
///////////////

Formulae.beep = () => Formulae.audioBeep.play();

Formulae.setExpression = function(moduleName, tag, spec) {
	/*
	if (!(typeof spec === "function")) {
		for (let prop in spec) {
			if (spec[prop] === undefined) {
				console.log("tag: " + tag + ", property: " + prop);
			}
			else if (spec[prop] == null) {
				console.log(prop + " is null");
			}
		}
	}
	*/
	
	Formulae.classesMap.set(tag, spec);
	if (moduleName != null) Formulae.moduleNameMap.set(tag, moduleName);
};

Formulae.createExpression = function(tag, ...children) {
	let spec = Formulae.classesMap.get(tag);
	if (spec == null) {
		spec = { clazz: Formulae.UnknownExpression, tag: tag };
	}
	
	let expr;
	
	if (typeof spec === "function") {
		expr = new spec();
	}
	else {
		expr = new spec.clazz();
		for (let prop in spec) {
			if (prop != "clazz") {
				if (spec[prop] != null) {
					expr[prop] = spec[prop];
				}
			}
		}
	}
	
	if (children !== null && children.length > 0) {
		for (let i = 0, n = children.length; i < n; ++i) {
			expr.addChild(children[i]);
		}
	}
	
	return expr;
};

// Output provenance: how an output row was produced. It is kept in handler.provenance as
//    { source, date, duration, provider, model, reasoning, usage, images, speech }
// source is "compute" or "converse", date is milliseconds since the epoch (when the result
// was produced), duration is in milliseconds, the last five are for converse only.
// usage is { input, cached, output } tokens. reasoning and usage are recorded only with
// the "Development/debug info" option (Formulae.AI.isDebugInfo).
// images, when images of the answer were drawn by an Images connection other than the
// Main one, is { provider, model, count, cost }; cost (USD, when the server reports it)
// only with the debug option. speech, likewise, for the clips spoken by the Speech
// connection.
// Any field but source may be null. A null provenance means "origin unknown".
// Always assign it with Formulae.setProvenance, which also updates the row's AI label.
//
// It is saved as attributes of the Formulae.Script.Row element. All of them are optional:
// files written before provenance existed have none, so their rows load as origin unknown.
// (They are NOT assumed to be computed: those files contain AI answers too.)

Formulae.PROVENANCE_SOURCES = [ "compute", "converse" ];

Formulae.provenanceToRow = function(provenance, rowElement) {
	if (provenance == null) return;
	
	rowElement.setAttribute("Source", provenance.source);
	if (provenance.date      != null) rowElement.setAttribute("Date",      String(provenance.date));
	if (provenance.duration  != null) rowElement.setAttribute("Duration",  String(provenance.duration));
	if (provenance.provider  != null) rowElement.setAttribute("Provider",  provenance.provider);
	if (provenance.model     != null) rowElement.setAttribute("Model",     provenance.model);
	if (provenance.reasoning != null) rowElement.setAttribute("Reasoning", provenance.reasoning);

	let usage = provenance.usage;
	if (usage != null) {
		if (usage.input  != null) rowElement.setAttribute("InputTokens",  String(usage.input));
		if (usage.cached != null) rowElement.setAttribute("CachedTokens", String(usage.cached));
		if (usage.output != null) rowElement.setAttribute("OutputTokens", String(usage.output));
	}

	// generated media: ImageProvider, ImageModel, …; SpeechProvider, SpeechModel, …
	for (let [ field, prefix ] of [ [ "images", "Image" ], [ "speech", "Speech" ] ]) {
		let media = provenance[field];
		if (media == null) continue;
		if (media.provider != null) rowElement.setAttribute(prefix + "Provider", media.provider);
		if (media.model    != null) rowElement.setAttribute(prefix + "Model",    media.model);
		if (media.count    != null) rowElement.setAttribute(prefix + "Count",    String(media.count));
		if (media.cost     != null) rowElement.setAttribute(prefix + "Cost",     String(media.cost));
	}

	// one per line
	if (provenance.problems?.length > 0) rowElement.setAttribute("Problems", provenance.problems.join("\n"));
};

Formulae.provenanceFromRow = function(rowElement) {
	let source = rowElement.getAttribute("Source");
	if (!Formulae.PROVENANCE_SOURCES.includes(source)) return null; // absent or unrecognized
	
	let integer = name => {
		let value = rowElement.getAttribute(name);
		return value !== null && /^\d+$/.test(value) ? Number(value) : null;
	};
	
	let usage = { input: integer("InputTokens"), cached: integer("CachedTokens"), output: integer("OutputTokens") };
	if (usage.input == null && usage.cached == null && usage.output == null) usage = null;

	let generated = prefix => {
		let cost = rowElement.getAttribute(prefix + "Cost");
		let media = {
			provider: rowElement.getAttribute(prefix + "Provider"),
			model:    rowElement.getAttribute(prefix + "Model"),
			count:    integer(prefix + "Count"),
			cost:     cost !== null && cost !== "" && isFinite(Number(cost)) ? Number(cost) : null
		};
		return media.provider == null && media.model == null && media.count == null ? null : media;
	};

	return {
		source:    source,
		date:      integer("Date"),
		duration:  integer("Duration"),
		provider:  rowElement.getAttribute("Provider"),
		model:     rowElement.getAttribute("Model"),
		reasoning: rowElement.getAttribute("Reasoning"),
		usage:     usage,
		images:    generated("Image"),
		speech:    generated("Speech"),
		problems:  (rowElement.getAttribute("Problems") ?? "").split("\n").filter(line => line !== "")
	};
};

Formulae.setProvenance = function(handler, provenance) {
	handler.provenance = provenance;
	Formulae.updateProvenanceLabel(handler);
};

// "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free" -> "nemotron-3-nano-omni-30b-a3b-reasoning"
Formulae.shortModelName = function(model) {
	let name = model.substring(model.lastIndexOf("/") + 1);
	let colon = name.indexOf(":");
	if (colon > 0) name = name.substring(0, colon);
	return name.length > 40 ? name.substring(0, 39) + "…" : name;
};

Formulae.updateProvenanceLabel = function(handler) {
	let div = handler.context?.canvas?.parentElement;
	if (!div) return; // not a row of the script
	
	let label = div.querySelector(":scope > .provenance");
	let provenance = handler.provenance;
	
	if (provenance == null || provenance.source != "converse") {
		if (label) label.remove();
		return;
	}
	
	if (!label) {
		label = document.createElement("div");
		label.classList.add("provenance");
		label.setAttribute("role", "button");
		label.tabIndex = 0;
		label.addEventListener("click", () => Formulae.showProvenance(handler));
		label.addEventListener("keydown", event => {
			if (event.key === "Enter" || event.key === " ") {
				event.preventDefault();
				event.stopPropagation();
				Formulae.showProvenance(handler);
			}
		});
		div.appendChild(label); // after the canvas, displayed before it (see formulae.css)
	}
	
	let img = document.createElement("img");
	img.src = "formulae/img/ai.svg";
	img.alt = "AI";
	
	let text = provenance.model != null ? Formulae.shortModelName(provenance.model) : (provenance.provider ?? "");
	
	label.replaceChildren(img, document.createTextNode(text));
	label.title = [ provenance.provider, provenance.model ].filter(x => x != null).join(" · ");
	let ariaLabel = Formulae.messages.labelAIGenerated + (label.title ? ": " + label.title : "");
	// a warning mark when some generated media could not be made; the details tell why
	if (provenance.problems?.length > 0) {
		let mark = document.createElement("span");
		mark.classList.add("provenance-warning");
		mark.textContent = "\u26A0";
		label.appendChild(mark);
		label.title += (label.title ? "\n" : "") + Formulae.messages.labelAIProblems;
		ariaLabel += ". " + Formulae.messages.labelAIProblems;
	}
	label.setAttribute("aria-label", ariaLabel);
};

Formulae.showProvenance = function(handler) {
	let provenance = handler.provenance;
	if (provenance == null) return;
	
	let table = document.createElement("table");
	table.classList.add("bordered", "provenance-details");
	
	let addRow = (name, value) => {
		let tr = table.insertRow();
		let th = document.createElement("th"); th.textContent = name; th.style.textAlign = "start";
		let td = document.createElement("td"); td.append(value);
		tr.append(th, td);
	};
	
	let tr = table.insertRow();
	let th = document.createElement("th"); th.colSpan = 2; th.textContent = Formulae.messages.labelAIDetails;
	tr.appendChild(th);
	
	if (provenance.provider != null) addRow(Formulae.messages.labelProvider, provenance.provider);
	if (provenance.model    != null) addRow(Formulae.messages.labelModel,    provenance.model);
	if (provenance.date     != null) {
		addRow(
			Formulae.messages.labelDate,
			new Date(provenance.date).toLocaleString(Formulae.locale, { timeZone: Formulae.timeZone, dateStyle: "long", timeStyle: "medium" })
		);
	}
	if (provenance.duration != null) addRow(Formulae.messages.labelDuration, Formulae.ellaspedTime(provenance.duration));
	let usage = provenance.usage;
	if (usage != null) {
		let tokens = n => n.toLocaleString(Formulae.locale);
		if (usage.input  != null) addRow(Formulae.messages.labelInputTokens,  tokens(usage.input));
		if (usage.cached != null) addRow(Formulae.messages.labelCachedTokens, tokens(usage.cached));
		if (usage.output != null) addRow(Formulae.messages.labelOutputTokens, tokens(usage.output));
	}
	for (let [ field, label ] of [ [ "images", Formulae.messages.labelImages ], [ "speech", Formulae.messages.labelSpeech ] ]) {
		let media = provenance[field];
		if (media == null) continue;
		// "muse-image-2 (2)", "… · $0.0200" with the cost
		let text = (media.model != null ? Formulae.shortModelName(media.model) : (media.provider ?? "")) +
			(media.count != null ? ` (${media.count})` : "") +
			(media.cost != null ? ` · $${media.cost.toFixed(4)}` : "");
		addRow(label, text);
	}
	if (provenance.problems?.length > 0) {
		let pre = document.createElement("pre");
		pre.textContent = provenance.problems.join("\n");
		addRow(Formulae.messages.labelProblems, pre);
	}
	if (provenance.reasoning != null && provenance.reasoning !== "") {
		let pre = document.createElement("pre");
		pre.textContent = provenance.reasoning;
		addRow(Formulae.messages.labelReasoning, pre);
	}
	
	let label = handler.context.canvas.parentElement.querySelector(":scope > .provenance"); // focus returns to it
	let close = document.createElement("button");
	close.textContent = Formulae.messages.labelClose;
	close.onclick = () => {
		Formulae.modal.style.display = "none";
		Formulae.modal.removeEventListener("keydown", onEscape);
		label?.focus();
	};
	let onEscape = event => { if (event.key === "Escape") close.onclick(); }; // returns the focus to the label
	Formulae.modal.addEventListener("keydown", onEscape);
	tr = table.insertRow();
	let td = tr.insertCell(); td.colSpan = 2; td.style.textAlign = "end";
	td.appendChild(close);
	
	Formulae.modalContent.removeChild(Formulae.modalContent.childNodes[0]);
	Formulae.modalContent.appendChild(table);
	
	Formulae.modal.style.display = "block";
	close.focus();
};

// Conversation start: a flag on an input (or definition) row. AI conversation history
// does not go above the nearest flagged row (see Formulae.AI.buildHistory).

Formulae.setConversationStart = function(handler, value) {
	handler.conversationStart = value;
	
	let div = handler.context?.canvas?.parentElement;
	if (div) {
		let label = div.querySelector(":scope > .conversation-start");
		if (value && !label) {
			label = document.createElement("div");
			label.classList.add("conversation-start");
			label.textContent = Formulae.messages.labelNewConversation;
			div.appendChild(label); // after the canvas, displayed before it (see formulae.css)
		}
		else if (!value && label) {
			label.remove();
		}
	}
	
	if (handler === Formulae.sHandler) Formulae.refreshConversationButton();
};

Formulae.toggleConversationStart = function() {
	if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
	Formulae.beforeChanges();
	Formulae.setConversationStart(Formulae.sHandler, !Formulae.sHandler.conversationStart);
};

Formulae.refreshConversationButton = function() {
	let button = document.getElementById("button-new-conversation");
	if (button) button.setAttribute("aria-pressed", Formulae.sHandler?.conversationStart === true);
};

Formulae.scriptToXML = async function() {
	let doc = document.implementation.createDocument("", "", null);
	let scriptElement = doc.createElement("expression");
	scriptElement.setAttribute("tag", "Formulae.Script");
	
	let moduleNames = [];
	
	let rowElement;
	for (let i = 0, n = Formulae.handlers.length; i < n; ++i) {
		rowElement = doc.createElement("expression");
		rowElement.setAttribute("tag", "Formulae.Script.Row");
		rowElement.setAttribute("type", Formulae.handlers[i].type);
		Formulae.provenanceToRow(Formulae.handlers[i].provenance, rowElement);
		if (Formulae.handlers[i].conversationStart) rowElement.setAttribute("ConversationStart", "true");
		rowElement.appendChild(await Formulae.handlers[i].expression.getXMLElement(doc, moduleNames));
		
		scriptElement.appendChild(rowElement);
	}
	doc.appendChild(scriptElement);
	
	scriptElement.setAttribute("Modules", moduleNames.toString());
	
	return doc;
}

Formulae.xmlToScript = async function(xml) {
	let parser = new DOMParser();
	let doc = parser.parseFromString(xml, "text/xml");
	let scriptElement = doc.documentElement;
	if (scriptElement.tagName != "expression" || scriptElement.getAttribute("tag") != "Formulae.Script") throw new Error(Formulae.messages.labelFileNotScript);
	
	//////////////////////////////////////
	
	scriptElement.getAttribute("Modules").split(",").forEach(packageName => {
		if (packageName !== "") { // for empty package list
			console.log(packageName);
			let packageInfo = Formulae.packages.get(packageName);
			if (packageInfo === undefined) {
				// not in packages.json: open the script anyway; its expressions from this package
				// are read permissively and shown as "Unknown expression" error boxes
				console.warn("Script requires unknown package " + packageName + ", ignored");
			}
			else {
				packageInfo.required = true;
			}
		}
	});
	
	await Formulae.loadViewResources();

	//////////////////////////////////////
	
	let rowElement;
	let handler;
	let expression;
	let promises;
	//
	let firstPromises;
	
	for (let i = 0, n = scriptElement.childElementCount; i < n; ++i) {
		rowElement = scriptElement. children[i]; // preventing obfuscation
		if (rowElement.tagName != "expression" || rowElement.getAttribute("tag") != "Formulae.Script.Row") throw new Error(Formulae.messages.labelFileNotScript);
		promises = [];
		expression = Formulae.xmlElementToExpression(rowElement.children[0], promises);
		handler = Formulae.addExpression(expression, rowElement.getAttribute("type"));
		Formulae.setProvenance(handler, Formulae.provenanceFromRow(rowElement));
		if (rowElement.getAttribute("ConversationStart") === "true") Formulae.setConversationStart(handler, true); // absent: false
		
		if (promises.length == 0) {
			handler.prepareDisplay();
			handler.display();
		}
		else {
			promises.splice(0, 0, handler);
			Promise.all(promises).then(function(values) {
				let handler = values[0];
				//console.log(handler);
				handler.prepareDisplay();
				handler.display();
			});
		}
		
		if (i == 0) firstPromises = promises;
	}
	
	await Promise.all(firstPromises);

	// If already editing, load the deferred edition/reducer resources for any newly-required
	// package and rebuild the panel. In view mode this is skipped — it happens when (if) the
	// user enters edit mode, so viewing a document never pays the icon-building cost.
	if (!Formulae.readMode) {
		await Formulae.ensureEditResources();
	}
}

Formulae.xmlToExpression = function(xmlText, promises, permisive = true) {
	let parser = new DOMParser();
	let doc = parser.parseFromString(xmlText, "text/xml");
	return Formulae.xmlElementToExpression(doc.documentElement, promises, permisive);
}

// permisiive:
//    * if set to true: On errors (unknown tag, invalid number of children, serialization strings) it creates appropiate error expressions
//    * if set to false: On errors, throws an exception

Formulae.xmlElementToExpression = function(xmlElement, promises, permisive = true) {
	let tag = xmlElement.getAttribute("tag");
	if (xmlElement.tagName != "expression" || tag == null) throw new Error(Formulae.messages.labelNotFormulae);
	
	let expression = Formulae.createExpression(tag);
	
	if (expression == null) {
		if (permisive) {
			expression = Formulae.createExpression("Error");
			expression.set("Description", "Unknown expression [" + tag + "]");
			expression.addChild(Formulae.createExpression("Null"));
			return expression;
		}
		else {
			throw new Error("Unknown expression [" + tag + "]");
		}
	}
	
	let n = xmlElement.childElementCount;
	
	if (expression.canHaveChildren(n)) {
		// ok
		let names = expression.getSerializationNames();
		if (names != null) {
			let strings = [];
			names.forEach(function(name, i) { strings.push(xmlElement.getAttribute(name)); });
			try {
				expression.setSerializationStrings(strings, promises);
			}
			catch (error) {
				if (permisive) {
					expression = Formulae.createExpression("Error");
					expression.set("Description", error);
					expression.addChild(Formulae.createExpression("Null"));
					return expression;
				}
				else {
					throw new Error(error);
				}
			}
		}
	}
	else { // invalid number of arguments
		let attributes = xmlElement.getAttributeNames();
		let attribute;
		
		expression = new Formulae.IllegalArgumentsExpression(tag);
		for (let i = 0, n = attributes.length; i < n; ++i) {
			attribute = attributes[i];
			if (attribute !== "tag") {
				expression.set(attribute, xmlElement.getAttribute(attribute));
			}
		}
	}
	
	//expression.children = new Array(n);
	
	let i, child;
	for (i = 0; i < n; ++i) {
		child = Formulae.xmlElementToExpression(xmlElement.children[i], promises);
		//expression.children[i] = child;
		expression.children.push(child);
		child.parent = expression;
		child.index = i;
	}
	
	return expression;
}

Formulae.clearHighlightedExpression = function() {
	if (Formulae.hExpression != null) {
		let context = Formulae.hHandler.context;
		
		let bkpOperation = context.globalCompositeOperation;
		context.globalCompositeOperation = "difference";
		
		let bkpStrokeStyle = context.strokeStyle;
		context.strokeStyle = "yellow";
		
		Formulae.hExpression.drawHighlightedShape(context);
		
		context.strokeStyle = bkpStrokeStyle;
		context.globalCompositeOperation = bkpOperation;
		
		Formulae.hExpression = null;
		Formulae.h_info.textContent = null;
	}
}

Formulae.beforeChanges = function() {
	Formulae.clearHighlightedExpression();
}

Formulae.mouseMove = function(handler, mouseEvent) {
	let x = mouseEvent.offsetX;
	if (!Formulae.ltr) x = handler.context.canvas.width - x;
	let test = handler.fromPoint(x, mouseEvent.offsetY);
	
	if (test !== Formulae.hExpression) { // current expression (test) has changed
		if (Formulae.readMode) {
			if (test !== null) {
				if (test.getTag() === "Internet.Hyperlink") {
					document.body.style.cursor = "pointer";
				}
				else {
					//if (Formulae.hExpression !== null && Formulae.hExpression.getTag() === "Internet.Hyperlink") {
						document.body.style.cursor = "default";
					//}
				}
			}
			
			Formulae.hExpression = test;
			return;
		}
		
		let context = handler.context;
		
		let bkpOperation = context.globalCompositeOperation;
		context.globalCompositeOperation = "difference";
		
		let bkpStrokeStyle = context.strokeStyle;
		context.strokeStyle = "yellow";
		
		if (Formulae.hExpression != null) {
			//let rect = Formulae.hExpression.getRectangle(true);
			//context.strokeRect(rect.x, rect.y, rect.width, rect.height);
			
			//Formulae.hExpression.drawHighlightedShape(context);
			Formulae.hExpression.drawHighlightedShape(Formulae.hHandler.context);
		}
		
		Formulae.hExpression = test;
		if (Formulae.hExpression != null) {
			Formulae.hHandler = handler;
			//let rect = Formulae.hExpression.getRectangle(true);
			//context.strokeRect(rect.x, rect.y, rect.width, rect.height);
			Formulae.hExpression.drawHighlightedShape(context);
		}
		
		context.strokeStyle = bkpStrokeStyle;
		context.globalCompositeOperation = bkpOperation;
		
		// info
		Formulae.h_info.textContent = Formulae.hExpression != null ? Formulae.getInfo(Formulae.hExpression) : null;
	}
};

Formulae.mouseOut = function(handler) {
	if (Formulae.readMode) {
		Formulae.hExpression = null;
		document.body.style.cursor = "default";
		return;
	}
	
	if (Formulae.hExpression != null) {
		let context = handler.context;
		
		let bkpOperation = context.globalCompositeOperation;
		context.globalCompositeOperation = "difference";
		
		let bkpStrokeStyle = context.strokeStyle;
		context.strokeStyle = "yellow";
		
		//let rect = Formulae.hExpression.getRectangle(true);
		//context.strokeRect(rect.x, rect.y, rect.width, rect.height);
		Formulae.hExpression.drawHighlightedShape(context);
		
		context.strokeStyle = bkpStrokeStyle;
		context.globalCompositeOperation = bkpOperation;
		
		Formulae.hExpression = null;
		Formulae.h_info.textContent = null;
	}
}

Formulae.mouseWheel = function() {
	if (Formulae.readMode) {
		Formulae.hExpression = null;
		document.body.style.cursor = "default";
		return;
	}
	
	Formulae.clearHighlightedExpression();
}

Formulae.mouseClick = function(handler, mouseEvent) {
	if (Formulae.readMode) {
		if (Formulae.hExpression !== null && Formulae.hExpression.getTag() === "Internet.Hyperlink") {
			let win = window.open(Formulae.hExpression.get("Value"), "_blank");
			win.focus();
		}
		
		return;
	}
	
	if (Formulae.menu.style.visibility == "visible") {
		Formulae.menu.style.visibility = "hidden";
		return;
	}
	
	if (Formulae.hExpression != null && Formulae.hExpression != Formulae.sExpression) {
		Formulae.setSelected(handler, Formulae.hExpression, true);
	}
}

Formulae.tap = function(handler, tapEvent) {
	/*
	if (Formulae.readMode) {
		let touches = tapEvent.touches;
		if (touches.length !== 1) return;
		let touchPoint = touches.item(0);
	}
	*/
};

Formulae.clearSelected = function() {
	if (Formulae.sExpression === null) return;
	
	let context = Formulae.sHandler.context;
	
	let bkpOperation = context.globalCompositeOperation;
	context.globalCompositeOperation = "difference";
	
	let bkpFillStyle = context.fillStyle;
	context.fillStyle = "white";
	
	Formulae.sExpression.drawSelecionShape(context);
	
	context.fillStyle = bkpFillStyle;
	context.globalCompositeOperation = bkpOperation;
	
	Formulae.sExpression = null;
};

Formulae.setSelected = function(handler, expression, removePrevious) {
	Formulae.clearHighlightedExpression();
	
	if (removePrevious && Formulae.sExpression != null) {
		let context = Formulae.sHandler.context;
		
		let bkpOperation = context.globalCompositeOperation;
		context.globalCompositeOperation = "difference";
		
		let bkpFillStyle = context.fillStyle;
		context.fillStyle = "white";
		
		//let bkpGlobalAlpha = context.globalAlpha;
		//context.globalAlpha = 1.0;
		
		//let rect = Formulae.sExpression.getRectangle(false);
		//context.fillRect(rect.x, rect.y, rect.width, rect.height);
		Formulae.sExpression.drawSelecionShape(context);
		
		//context.globalAlpha = bkpGlobalAlpha;
		context.fillStyle = bkpFillStyle;
		context.globalCompositeOperation = bkpOperation;
	}
	
	Formulae.sExpression = expression;
	Formulae.sHandler = handler;
	Formulae.refreshConversationButton();
	
	let context = Formulae.sHandler.context;
	
	let bkpOperation = context.globalCompositeOperation;
	context.globalCompositeOperation = "difference";
	
	let bkpFillStyle = context.fillStyle;
	context.fillStyle = "white";
	
	//let bkpGlobalAlpha = context.globalAlpha;
	//context.globalAlpha = 1.0;
	
	let rect = Formulae.sExpression.getRectangle(false);
	//context.fillRect(rect.x, rect.y, rect.width, rect.height);
	Formulae.sExpression.drawSelecionShape(context);
	
	//context.globalAlpha = bkpGlobalAlpha;
	context.fillStyle = bkpFillStyle;
	context.globalCompositeOperation = bkpOperation;
	
	if (!removePrevious) {
		Formulae.hExpression = null;
		Formulae.h_info.textContent = null;
	}
	
	// scrolling
	
	//let e = document.documentElement;
	let e = document.getElementById("main");
	
	if (e.scrollWidth > e.clientWidth) {
		//                                 Absolute x of the point                Absolute x of the right side of the viewpoint
		//        ______________________________________^______________________________      _____________^______________
		//       /                                                                     \    /                            \
		let dx = (Formulae.sHandler.context.canvas.offsetLeft + rect.x + rect.width + 10) - (e.scrollLeft + e.clientWidth);
		if (dx < 0) {
			dx = (Formulae.sHandler.context.canvas.offsetLeft + rect.x - 10) - e.scrollLeft;
			if (dx > 0) dx = 0;
		}
		if (dx != 0) e.scrollLeft += dx;
	}
	
	if (e.scrollHeight > e.clientHeight) {
		let dy = (Formulae.sHandler.context.canvas.offsetTop + rect.y + rect.height + 10) - (e.scrollTop + e.clientHeight);
		if (dy < 0) {
			dy = (Formulae.sHandler.context.canvas.offsetTop + rect.y - 10) - e.scrollTop;
			if (dy > 0) dy = 0;
		}
		if (dy != 0) e.scrollTop += dy;
	}
	
	Formulae.s_info.textContent = Formulae.getInfo(Formulae.sExpression);
}

Formulae.getInfo = function(expr) {
	let info = expr.getName();
	
	if (expr.parent instanceof Expression) {
		info += Formulae.messages.labelIsTheChild + (expr.index + 1) + "/" + expr.parent.children.length;
		
		let name = expr.parent.getChildName(expr.index);
		if (name != null) info += " (" + name + ")";
		
		info += Formulae.messages.labelOfItsParentA + expr.parent.getName();
	}
	
	return info;
}

Formulae.editionEscape = function() {
	if (Formulae.sExpression.parent instanceof Expression) {
		Formulae.setSelected(Formulae.sHandler, Formulae.sExpression.parent, true);
	}
	else {
		Formulae.beep();
	}
}

Formulae.editionArrow = function(direction) {
	if (Formulae.readMode) {
		return;
	}
	
	let test = Formulae.sExpression.moveOut(direction);
	
	if (test != null && test != Formulae.sExpression) {
		Formulae.setSelected(Formulae.sHandler, test, true);
	}
	else { // move to upper or lower expression
		if (direction == Expression.UP && Formulae.sHandler.index > 0) {
			let previousHandler = Formulae.handlers[Formulae.sHandler.index - 1];
			let test = previousHandler.expression.moveTo(direction);
			Formulae.setSelected(previousHandler, test, true);
			return;
		}
		
		if (direction == Expression.DOWN && Formulae.sHandler.index < Formulae.handlers.length - 1) {
			let previousHandler = Formulae.handlers[Formulae.sHandler.index + 1];
			let test = previousHandler.expression.moveTo(direction);
			Formulae.setSelected(previousHandler, test, true);
			return;
		}
		
		Formulae.beep();
	}
}

Formulae.editionInsert = function(before) {
	let parent = Formulae.sExpression.parent;
	
	if (parent instanceof Expression) {
		Formulae.beforeChanges();
		
		let index = Formulae.sExpression.index + (before ? 0 : 1);
		if (parent.canInsertChildAt(index)) {
			let n = new Expression.Null();
			parent.addChildAt(index, n);
			Formulae.sHandler.prepareDisplay();
			Formulae.sHandler.display();
			Formulae.setSelected(Formulae.sHandler, n, false);
		}
	}
}

Formulae.editionDelete = function() {
	Formulae.beforeChanges();
	let newSelection = null;
	
	if (Formulae.sExpression.getTag() != "Null") { // selection is not the null expression
		if (Formulae.sExpression.children.length == 1) { // only one child, unboxing
			newSelection = Formulae.sExpression.children[0];
			Formulae.sExpression.replaceBy(newSelection);
		}
		else { // not only one child, nullifying
			newSelection = new Expression.Null();
			Formulae.sExpression.replaceBy(newSelection);
		}
	}
	else { // selection is the null expression
		let parent = Formulae.sExpression.parent;
		if (!(parent instanceof Expression)) return Formulae.beep();
		
		let index = Formulae.sExpression.index;
		
		if (parent.canRemoveChildAt(index)) { // child can be removed
			parent.removeChildAt(index);
			if (index >= parent.children.length) --index; // new index is the sibling at left
			newSelection = index >= 0 ? parent.children[index] : parent;
		}
		else { // child cannot be removed
			if (parent.children.length != 2) return;
			
			// only two children, deleting sibling
			newSelection = parent.children[1 - index];
			parent.replaceBy(newSelection);
		}
	}
	
	Formulae.sHandler.prepareDisplay();
	Formulae.sHandler.display();
	Formulae.setSelected(Formulae.sHandler, newSelection, false);
}

Formulae.editionCut = async function() {
	if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
	Formulae.beforeChanges();
	
	let nullExpression = new Expression.Null();
	Formulae.sExpression.replaceBy(nullExpression);
	navigator.clipboard.writeText(new XMLSerializer().serializeToString(await Formulae.sExpression.toXML()));
	
	Formulae.sHandler.prepareDisplay();
	Formulae.sHandler.display();
	
	Formulae.setSelected(Formulae.sHandler, nullExpression, false);
}

Formulae.editionCopy = async function() {
	Formulae.writeToClipboard(new XMLSerializer().serializeToString(await Formulae.sExpression.toXML()));
}

Formulae.writeToClipboard = function(text) {
	Formulae.clipboard = text;
	
	try {
		navigator.clipboard.writeText(text);
		console.log("via navigator.clipboard.writeText");
	}
	catch (error) {
		console.log(error);
		let textArea = document.createElement("textarea");
		textArea.value = text;
		
		// Avoid scrolling to bottom
		textArea.style.top = "0";
		textArea.style.left = "0";
		textArea.style.position = "fixed";
		
		document.body.appendChild(textArea);
		textArea.focus();
		textArea.select();
		
		document.execCommand("copy");
		
		document.body.removeChild(textArea);
		console.log("document.execCommand(copy)");
	};
}

Formulae.editionPaste = function() {
	if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
	Formulae.beforeChanges();
	
	/*
	navigator.permissions.query({ name: "clipboard-read" }).then(result => {
		console.log(result);
		if (result.state == "granted" || result.state == "prompt") {
			//navigator.clipboard.read().then(data => {
			//	if (data.items.length <= 1) {
			//		console.log(data.items.length);
			//	}
			//	else {
			//		for (let i = 0; i < data.items.length; i++) {
			//			console.log(i + ": " + data.items[i].type);
			//			//if (data.items[i].type != "image/png") {
			//			//	alert("Clipboard contains non-image data. Unable to access it.");
			//			//} else {
			//			//	const blob = data.items[i].getType("image/png");
			//			//	imgElem.src = URL.createObjectURL(blob);
			//			//}
			//		}
			//	}
			//});
			
			navigator.clipboard.readText().then(text => {
				let promises = [];
				let expr;
				
				try {
					expr = Formulae.xmlToExpression(text, promises);
					if (promises.length > 0) {
						Promise.all(promises).then(() => {
							Formulae.sExpression.replaceBy(expr);
							Formulae.sHandler.prepareDisplay();
							Formulae.sHandler.display();
							Formulae.setSelected(Formulae.sHandler, expr, false);
							return;
						});
					}
				}
				catch (err) {
					expr = Formulae.createExpression("String.String");
					expr.set("Value", text);
				}
				
				Formulae.sExpression.replaceBy(expr);
				Formulae.sHandler.prepareDisplay();
				Formulae.sHandler.display();
				Formulae.setSelected(Formulae.sHandler, expr, false);
			});
		}
	});
	*/
	
	Formulae.readClipboard().then(text => {
		let promises = [];
		let expr;
		
		/*
		try {
			expr = Formulae.xmlToExpression(text, promises);
			console.log(promises.length);
			console.log(expr);
			if (promises.length > 0) {
				Promise.all(promises).then(() => {
					Formulae.sExpression.replaceBy(expr);
					Formulae.sHandler.prepareDisplay();
					Formulae.sHandler.display();
					Formulae.setSelected(Formulae.sHandler, expr, false);
					return;
				});
			}
		}
		catch (err) {
			expr = Formulae.createExpression("String.String");
			expr.set("Value", text);
		}
		
		Formulae.sExpression.replaceBy(expr);
		Formulae.sHandler.prepareDisplay();
		Formulae.sHandler.display();
		Formulae.setSelected(Formulae.sHandler, expr, false);
		*/
		
		try {
			expr = Formulae.xmlToExpression(text, promises);
			Formulae.sExpression.replaceBy(expr);
			
			if (promises.length > 0) {
				Promise.all(promises).then(() => {
					Formulae.sHandler.prepareDisplay();
					Formulae.sHandler.display();
					Formulae.setSelected(Formulae.sHandler, expr, false);
				});
				
				return;
			}
		}
		catch (err) {
			expr = Formulae.createExpression("String.Text");
			expr.set("Value", text);
			Formulae.sExpression.replaceBy(expr);
		}
		
		Formulae.sHandler.prepareDisplay();
		Formulae.sHandler.display();
		Formulae.setSelected(Formulae.sHandler, expr, false);
	});
}

Formulae.readClipboard = async function() {
	try {
		let promise = navigator.clipboard.readText();
		console.log("via navigator.clipboard.readText");
		return promise;
	}
	catch (error) {
		console.log(error);
		try {
			let text = window.clipboardData.getData('Text');
			console.log("via window.clipboardData.getData");
			return Promise.resolve(text);
		}
		catch (error) {
			console.log(error);
			try {
				let textArea = document.createElement("textarea");
				
				// Avoid scrolling to bottom
				textArea.style.top = "0";
				textArea.style.left = "0";
				textArea.style.position = "fixed";
				
				document.body.appendChild(textArea);
				textArea.focus();
				let success = document.execCommand("paste");
				
				let text = textArea.value;
				document.body.removeChild(textArea);
				
				if (!success) {
					throw null;
				}
				
				console.log("via document.execCommand(paste)");
				return Promise.resolve(text);
			}
			catch (error) {
				console.log(error);
				console.log("via Formulae.clipboard");
				return Promise.resolve(Formulae.clipboard);
			}
		}
	}
}

Formulae.editionInsertRowAfter = function() {
	Formulae.beforeChanges();
	
	let index = Formulae.sHandler.index;
	let n = Formulae.handlers.length - 1;
	
	do ++index; while (index < n && Formulae.handlers[index].type == Formulae.ROW_OUTPUT);
	
	let hNull = Formulae.insertExpression(new Expression.Null(), Formulae.ROW_INPUT, index);
	
	hNull.prepareDisplay();
	hNull.display();
	
	Formulae.setSelected(Formulae.handlers[index], Formulae.handlers[index].expression.moveTo(Expression.DOWN), true);
}

Formulae.editionInsertRowBefore = function() {
	Formulae.beforeChanges();
	
	let index = Formulae.sHandler.index;
	
	while (index > 0 && Formulae.handlers[index].type == Formulae.ROW_OUTPUT) --index;
	
	let hNull = Formulae.insertExpression(new Expression.Null(), Formulae.ROW_INPUT, index);
	
	hNull.prepareDisplay();
	hNull.display();
	
	Formulae.setSelected(Formulae.handlers[index], Formulae.handlers[index].expression.moveTo(Expression.DOWN), true);
}

Formulae.editionDeleteRow = function() {
	let index = Formulae.sHandler.index;
	
	if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) {
		Formulae.deleteExpressions(index, 1);
	}
	else {
		let count = 1;
		let i = index + 1;
		let n = Formulae.handlers.length - 1;
		
		while (i < n && Formulae.handlers[i].type == Formulae.ROW_OUTPUT) {
			++i;
			++count;
		}
		
		Formulae.deleteExpressions(index, count);
	}
	
	if (Formulae.handlers.length == 0) {
		let hNull = Formulae.insertExpression(new Expression.Null(), Formulae.ROW_INPUT, index);
		
		hNull.prepareDisplay();
		hNull.display();
	}
	
	if (index >= Formulae.handlers.length) {
		index = Formulae.handlers.length - 1;
	}
	
	Formulae.setSelected(Formulae.handlers[index], Formulae.handlers[index].expression.moveTo(Expression.DOWN), true);
}

Formulae.editionAction = function() {
	let actions = Formulae.actionMap.get(Formulae.sExpression.getTag());
	
	if (actions == null) return Formulae.beep();
	
	Formulae.beforeChanges();
	
	if (!actions[0].isAvailableNow()) return Formulae.beep();
	actions[0].doAction();
}

/*
Formulae.copyAsImage = function() {
	let newCanvas = document.createElement("canvas");
	let newContext = newCanvas.getContext('2d');
	let e = Formulae.sHandler.expression;
	let newHandler = new ExpressionHandler(e, newContext, Formulae.ROW_EXPORT);
	newHandler.prepareDisplay(newContext);
	newHandler.display(newContext, 0, 0);
	
	newCanvas.toBlob(function(blob) {
		const item = new ClipboardItem({ "image/png": blob });
		navigator.clipboard.write([item]); 
	});
	
	// restore parentship
	Formulae.sHandler.setExpression(e);
}
*/

// Renders an expression to an SVG string using the expression engine.
// Layout is done on a real canvas (measureText needs accurate metrics); the
// drawing is captured by an SVGContext shim. The input is cloned, so a live
// REPL expression can be passed safely. Reusable beyond edition icons (docs,
// website, sharing).
Formulae.renderExpressionSVG = function(expression, border = 1, background = null) {
	let e = expression.clone();

	// 1. lay out on a real canvas
	let realCanvas = document.createElement("canvas");
	let realContext = realCanvas.getContext("2d");
	let handler = new ExpressionHandler(e, realContext, Formulae.ROW_EXPORT);
	handler.prepareDisplay(); // computes e.width/height, sizes the canvas, sets font/baseline, applies the RTL flip (to realContext)

	let w = e.width + 2 * border;
	let h = e.height + 2 * border;

	// 2. draw to the SVG shim, sharing the font-metrics context
	let svg = new SVGContext(realContext);
	svg.fontInfo = realContext.fontInfo;
	svg.canvas = { width: w, height: h, style: {} };
	svg.fontInfo.setForContext(svg);
	svg.textBaseline = "bottom";

	// optional background, covering the whole area (drawn before the content transform)
	if (background != null) {
		svg.fillStyle = background;
		svg.fillRect(0, 0, w, h);
	}

	// content margin / RTL flip (mirrors ExpressionHandler.prepareDisplay, using border)
	if (Formulae.ltr) {
		svg.translate(border, border);
	}
	else {
		svg.translate(w - border, border);
		svg.scale(-1, 1);
	}

	svg.fillStyle = "black";
	e.display(svg, 0, 0);

	return svg.toSVG(w, h);
};

// Convenience: SVG markup as a data URL usable directly in <img src="...">
Formulae.renderExpressionSVGDataURL = function(expression) {
	return "data:image/svg+xml," + encodeURIComponent(Formulae.renderExpressionSVG(expression));
};

Formulae.saveAsImage = function() {
	if (Formulae.saveAsImageForm === undefined) {
		let table;
		
		table = document.createElement("table");
		table.classList.add("bordered");
		table.innerHTML =
`
<tr>
<th colspan=2>Save expression as image
<tr>
<td>Background
<td><input type='radio' name='radio' value='t' checked>Transparent
<br><input type='radio' name='radio' value='w'>White
<br><input type='radio' name='radio' value='n'>Non-white
<br><input type='radio' name='radio' value='a'>Answer
<br><input type='radio' name='radio' value='d'>Definition
<tr>
<td>Border (pixels):
<td><input type="number" value="10" min="-9999" max="9999">
<tr>
<td>Format
<td><input type='radio' name='format' value='png' checked>PNG<br><input type='radio' name='format' value='svg'>SVG
<tr>
<th colspan=2><button>Ok</button>

`;

		Formulae.saveAsImageForm = table;
	}
	
	let tableRows  = Formulae.saveAsImageForm.rows;
	let border     = tableRows[2].cells[1].firstChild;
	let ok         = tableRows[4].cells[0].firstChild;
	
	ok.onclick = () => {
		let b = parseInt(border.value);
		if (isNaN(b)) {
			alert("Invalid value");
			return;
		}
		
		Formulae.resetModal();

		let bgColor = {
			t: null,
			w: "white",
			n: Formulae.NON_WHITE_BACKGROUND,
			a: "lightgray",
			d: "wheat",
		}[Formulae.saveAsImageForm.querySelector("input[name='radio']:checked").value];

		// SVG export (vector) — renders through the expression engine via the SVGContext shim
		if (Formulae.saveAsImageForm.querySelector("input[name='format']:checked").value === "svg") {
			let svg = Formulae.renderExpressionSVG(Formulae.sExpression, b, bgColor);

			let a = document.createElement('a');
			a.download = 'download.svg';
			a.href = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
			a.textContent = 'Download ready';
			a.style = 'display:none';
			a.click();
			return;
		}

		let a = document.createElement('a');
		a.download = 'download.png';
		
		let e = Formulae.sExpression.clone();
		
		let newCanvas = document.createElement("canvas");
		newCanvas.width = e.width + 2 * b;
		newCanvas.height = e.height + 2 * b;
		
		let newContext = newCanvas.getContext('2d');
		let newHandler = new ExpressionHandler(e, newContext, Formulae.ROW_EXPORT);
		
		newHandler.prepareDisplay(false);
		
		if (bgColor !== null) {
			newContext.save();
			newContext.fillStyle = bgColor;
			newContext.fillRect(-1, -1, newCanvas.width, newCanvas.height);
			newContext.restore();
		}
		
		// newHandler.prepareDisplay set the coordinates at (1, 1)
		newHandler.display(b - 1, b - 1);
		
		a.href = newCanvas.toDataURL();
		a.textContent = 'Download ready';
		a.style='display:none';
		a.click();
	};
	
	Formulae.setModal(Formulae.saveAsImageForm);
	
	/*
	let a = document.createElement('a');
	a.download = 'download.png';
	
	let newCanvas = document.createElement("canvas");
	let newContext = newCanvas.getContext('2d');
	let e = Formulae.sExpression.clone();
	let newHandler = new ExpressionHandler(e, newContext, Formulae.ROW_EXPORT);
	newHandler.prepareDisplay(newContext);
	newHandler.display(newContext, 0, 0);
	
	a.href = newCanvas.toDataURL();
	a.textContent = 'Download ready';
	a.style='display:none';
	a.click();
	*/
}

Formulae.f1 = function() {
	window.open("/?reference=" + Formulae.sExpression.getTag());
}

Formulae.showSelectionXML = async function () {
	let blob = new Blob([new XMLSerializer().serializeToString(await Formulae.sExpression.toXML())], { type: 'text/xml' });
	let dataURI = window.URL.createObjectURL(blob);
	let win = window.open(dataURI);
	
	if (!Formulae.ltr) win.document.body.style.direction = "rtl"; // it does not work
}

Formulae.showScriptXML = async function() {
	let xmlDocument = await Formulae.scriptToXML();
	let blob = new Blob([new XMLSerializer().serializeToString(xmlDocument)], {type: 'text/xml'});
	let dataURI = window.URL.createObjectURL(blob);
	let win = window.open(dataURI);
	
	if (!Formulae.ltr) win.document.body.style.direction = "rtl"; // it does not work
}

Formulae.changeType = function() {
	if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
	Formulae.beforeChanges();
	
	Formulae.sHandler.type = (Formulae.sHandler.type == Formulae.ROW_INPUT ? Formulae.ROW_PERSISTENT : Formulae.ROW_INPUT);
	
	let container = document.getElementById("container");
	container. children[Formulae.sHandler.index].style.backgroundColor = (Formulae.sHandler.type == Formulae.ROW_INPUT ? "white" : "wheat"); // preventing obfuscation
	
	Formulae.sHandler.display();
	
	Formulae.setSelected(Formulae.sHandler, Formulae.sExpression, false);
}

Formulae.setCompute = function(compute) {
	Formulae.isCompute = compute;
	document.getElementById("button-compute").setAttribute("aria-pressed", compute);
	document.getElementById("button-converse").setAttribute("aria-pressed", !compute);
}

Formulae.sendSticky = async function() {
	switch (Formulae.serverType) {
		case 0: { // browser
			}
			break;
		
		case 1: { // local
				let m = 0;
				let errors = false;
				
				for (let i = 0, n = Formulae.handlers.length; i < n; ++i) {
					if (Formulae.handlers[i].type == Formulae.ROW_PERSISTENT) {
						fetch(
							Formulae.localServer + "/noanswer",
							{
								method: "POST",
								headers: {
									"locale"  : Formulae.locale,
									"timezone": Formulae.timeZone
								},
								body: new XMLSerializer().serializeToString(await Formulae.handlers[i].expression.toXML())
							}
						)
						.catch(error => {
							if (!errors) {
								alert(Formulae.messages.labelLocalConnectionError);
								errors = true;
							}
						});
						
						++m;
					}
				}
				
				alert(m + Formulae.messages.labelExpressionsSent);
			}
			break;
		
		case 2:  // remote
			alert(Formulae.messages.labelToolRemoteServerOnly);
			break;
	}
}

/*
Formulae.onEnter = function(alt) {
	if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
	
	if (Formulae.sHandler.type == Formulae.ROW_PERSISTENT && Formulae.serverType == 2) return Formulae.beep();
	
	if (Formulae.sHandler.expression.getTag().startsWith("Typesetting")) {
		alert("Expression does not seem to be computable");
		return;
	}
	
	//////////////////////////////////////////////////////////////////
	
	Formulae.beforeChanges();
	
	//Formulae.clearHighlightedExpression();
	
	let index = Formulae.sHandler.index;
	
	let wait = Formulae.createExpression("Formulae.WaitingExpression");
	
	let hResult, hNull = null;
	
	if (index == Formulae.handlers.length - 1) { // new result
		hResult = Formulae.addExpression(wait, Formulae.ROW_OUTPUT);
		hNull = Formulae.addExpression(new Expression.Null(), Formulae.ROW_INPUT);
	}
	else {
		hResult = Formulae.handlers[index + 1];
		
		if (hResult.type == Formulae.ROW_OUTPUT) { // previous result
			hResult.setExpression(wait);
			Formulae.setProvenance(hResult, null); // the previous result's origin no longer applies
		}
		else { // no previous result, it needs to be created
			hResult = Formulae.insertExpression(wait, Formulae.ROW_OUTPUT, index + 1);
		}
	}
	
	hResult.prepareDisplay();
	hResult.display();
	
	if (hNull != null) {
		hNull.prepareDisplay();
		hNull.display();
	}
	
	if (index + 2 <= Formulae.handlers.length - 1) {
		Formulae.setSelected(Formulae.handlers[index + 2], Formulae.handlers[index + 2].expression.moveTo(Expression.DOWN), true);
	}
	else {
		Formulae.setSelected(Formulae.handlers[index + 1], Formulae.handlers[index + 1].expression.moveTo(Expression.DOWN), true);
	}
	
	let promises = [];
	
	let remote = Formulae.serverType == 1;
	let expr = remote ? Formulae.buildExpressionForRemoteServer(index) : Formulae.handlers[index].expression;
	
	Formulae.toServer(expr, remote, alt, promises)
	.then(expr => {
		if (alt && expr.getTag() == "Null") {
			Formulae.deleteExpressions(hResult.index, 1);
			//alert("Expression sent lo local server");
			return;
		}
		
		if (promises.length == 0) {
			hResult.setExpression(expr)
			hResult.prepareDisplay();
			hResult.display();
			
			if (hResult == Formulae.sHandler) {
				Formulae.setSelected(hResult, hResult.expression.moveTo(Expression.DOWN), false);
			}
		}
		else {
			Promise.all(promises).then(() => {
				hResult.setExpression(expr)
				hResult.prepareDisplay();
				hResult.display();
				
				if (hResult == Formulae.sHandler) {
					Formulae.setSelected(hResult, hResult.expression.moveTo(Expression.DOWN), false);
				}
			});
		}
	});
}
*/

Formulae.onEnter = alt => {
	if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
	
	let isPersistent = Formulae.sHandler.type == Formulae.ROW_PERSISTENT;
	
	if (isPersistent && Formulae.serverType == 2) return Formulae.beep();
	
	//let tag = Formulae.sHandler.expression.getTag();
	//if (tag !== "Typesetting.Paragraph" && tag !== "Typesetting.MultiParagraph") {
	
	if (Formulae.isCompute) {
		Formulae.compute(alt, isPersistent);
	}
	else {
		Formulae.converse();
	}
	
	//////////////////////////////////////////////////////////////////
	/*
	
	if (Formulae.sHandler.type == Formulae.ROW_PERSISTENT) {
		let index = Formulae.sHandler.index;
		let handler = Formulae.handlers[index].clone();
		handler.setExpression(Formulae.handlers[index].expression.clone());
		ReductionManager.prepareReduction(handler.expression);
		let session = new ReductionSession(null, null, 20); // locale, timezone, max precision
		await ReductionManager.reduce(handler.expression, session);
		alert("Ok");
		return;
	}
	
	*/
	//////////////////////////////////////////////////////////////////
	
};

Formulae.compute = (alt, isPersistent) => {
	Formulae.beforeChanges();
	
	//Formulae.clearHighlightedExpression();
	
	let index = Formulae.sHandler.index;
	
	//let wait = Formulae.createExpression("Formulae.WaitingExpression");
	let wait = Formulae.createExpression("Formulae.WaitingCancelExpression");
	
	let hResult, hNull = null;
	
	if (index == Formulae.handlers.length - 1) { // new result
		hResult = Formulae.addExpression(wait, Formulae.ROW_OUTPUT);
		hNull = Formulae.addExpression(new Expression.Null(), Formulae.ROW_INPUT);
	}
	else {
		hResult = Formulae.handlers[index + 1];
		
		if (hResult.type == Formulae.ROW_OUTPUT) { // previous result
			hResult.setExpression(wait);
			Formulae.setProvenance(hResult, null); // the previous result's origin no longer applies
		}
		else { // no previous result, it needs to be created
			hResult = Formulae.insertExpression(wait, Formulae.ROW_OUTPUT, index + 1);
		}
	}
	
	hResult.prepareDisplay();
	hResult.display();
	
	if (hNull != null) {
		hNull.prepareDisplay();
		hNull.display();
	}
	
	if (index + 2 <= Formulae.handlers.length - 1) {
		Formulae.setSelected(Formulae.handlers[index + 2], Formulae.handlers[index + 2].expression.moveTo(Expression.DOWN), true);
	}
	else {
		Formulae.setSelected(Formulae.handlers[index + 1], Formulae.handlers[index + 1].expression.moveTo(Expression.DOWN), true);
	}
	
	///////////// reduction
	
	//let hReduction = hResult.clone();
	//hReduction.setExpression(Formulae.handlers[index].expression.clone());
	
	let hReduction = new ExpressionHandler(Formulae.handlers[index].expression.clone(), hResult.context, hResult.type);
	
	let session = new ReductionSession(null, null, 20);
	wait.session = session;
	
	ReductionManager.internalizeNumbersHandler(hReduction, session); // Internalization
	
	let start = new Date().valueOf();
	
	setTimeout(async () => {
		await ReductionManager.reduceHandler(hReduction, session);
		
		if (session.isCanceled) return;
		
		console.log(Formulae.ellaspedTime(new Date().valueOf() - start));
		
		if (alt || isPersistent) {
			Formulae.deleteExpressions(hResult.index, 1);
			return;
		}
		
		hResult.setExpression(hReduction.expression);
		let end = new Date().valueOf();
		Formulae.setProvenance(hResult, { source: "compute", date: end, duration: end - start, provider: null, model: null, reasoning: null, usage: null });
		
		ReductionManager.externalizeNumbersHandler(hResult, session); // Externalization
		
		hResult.prepareDisplay();
		hResult.display();
		
		Formulae.lastResult = hResult.expression;
	}, 0);
	
	/*
	await ReductionManager.reduceHandler(hReduction, session);
	console.log(Formulae.ellaspedTime(new Date().valueOf() - start));
	
	hResult.setExpression(hReduction.expression);
	hResult.prepareDisplay();
	hResult.display();
	*/
}

Formulae.converse = () => {
	let info = Formulae.AI?.getActiveProvider();
	if (!info) {
		alert("AI provider is not configured.");
		return;
	}

	if (info.provider === Formulae.AI.demoProvider && !Formulae.AI.isDemoAllowed()) {
		Formulae.AI.showDemoDialog(() => Formulae.converse());
		return;
	}

	Formulae.beforeChanges();
	
	//Formulae.clearHighlightedExpression();
	
	let index = Formulae.sHandler.index;
	
	//let wait = Formulae.createExpression("Formulae.WaitingExpression");
	let wait = Formulae.createExpression("Formulae.WaitingCancelExpression");
	let controller = new AbortController();
	wait.controller = controller;
	
	let hResult, hNull = null;
	
	if (index == Formulae.handlers.length - 1) { // new result
		hResult = Formulae.addExpression(wait, Formulae.ROW_OUTPUT);
		hNull = Formulae.addExpression(new Expression.Null(), Formulae.ROW_INPUT);
	}
	else {
		hResult = Formulae.handlers[index + 1];
		
		if (hResult.type == Formulae.ROW_OUTPUT) { // previous result
			hResult.setExpression(wait);
			Formulae.setProvenance(hResult, null); // the previous result's origin no longer applies
		}
		else { // no previous result, it needs to be created
			hResult = Formulae.insertExpression(wait, Formulae.ROW_OUTPUT, index + 1);
		}
	}
	
	hResult.prepareDisplay();
	hResult.display();
	
	if (hNull != null) {
		hNull.prepareDisplay();
		hNull.display();
	}
	
	if (index + 2 <= Formulae.handlers.length - 1) {
		Formulae.setSelected(Formulae.handlers[index + 2], Formulae.handlers[index + 2].expression.moveTo(Expression.DOWN), true);
	}
	else {
		Formulae.setSelected(Formulae.handlers[index + 1], Formulae.handlers[index + 1].expression.moveTo(Expression.DOWN), true);
	}
	
	///////////// converse
	
	setTimeout(async () => {
		let start = new Date().valueOf();
		
		// Provider and model are taken from the active connection first, so an error row
		// records which connection failed; a successful answer then refines the model
		// (the server may report a more precise one, the demo connection has no parameters)
		let active = Formulae.AI.getActiveProvider();
		let provenance = {
			source:    "converse",
			date:      null,
			duration:  null,
			provider:  active?.provider.getProviderName() ?? null,
			model:     active?.connection.parameters.model ?? null,
			reasoning: null,
			usage:     null,
			images:    null,
			speech:    null
		};
		
		try {
			let xml = new XMLSerializer().serializeToString(await Formulae.handlers[index].expression.toXML());
			
			let demo = active?.provider === Formulae.AI.demoProvider;
			let history = await Formulae.AI.buildHistory(
				index,
				demo ? Formulae.AI.DEMO_HISTORY_BUDGET : Formulae.AI.HISTORY_BUDGET,
				demo ? Formulae.AI.DEMO_MEDIA_BUDGET   : Formulae.AI.MEDIA_BUDGET
			);
			console.info(`AI history: ${history.turns.length / 2} earlier pair(s) sent`);

			let response = await Formulae.AI.sendToAI(xml, controller, history.turns, history.carry);
			
			if (controller.signal.aborted) return;
			
			let promises = [];
			let responseExpr = Formulae.xmlToExpression(response.xml, promises);
			await Promise.all(promises);
			
			hResult.setExpression(responseExpr);
			provenance.provider  = response.provider;
			provenance.model     = response.model ?? provenance.model;
			if (response.images) { // drawn by another connection (the Images connection)
				provenance.images = { ...response.images, cost: Formulae.AI.isDebugInfo() ? response.images.cost : null };
			}
			if (response.speech) { // spoken by the Speech connection
				provenance.speech = { ...response.speech, cost: Formulae.AI.isDebugInfo() ? response.speech.cost : null };
			}
			if (response.problems?.length > 0) provenance.problems = response.problems; // shown with a warning mark
			if (Formulae.AI.isDebugInfo()) { // for development only, off by default
				provenance.reasoning = response.reasoning;
				provenance.usage     = response.usage;
			}
		}
		catch (e) {
			if (e.name === "AbortError") {
				return;
			}
			
			console.log(e);
			let errExpr = Formulae.createExpression("Error");
			errExpr.set("Description", e.message);
			errExpr.addChild(Formulae.createExpression("Null"));
			hResult.setExpression(errExpr);
		}
		
		provenance.date     = new Date().valueOf();
		provenance.duration = provenance.date - start;
		Formulae.setProvenance(hResult, provenance);
		
		console.log(Formulae.ellaspedTime(provenance.duration));
		
		hResult.prepareDisplay();
		hResult.display();
	}, 0);
}

Formulae.ellaspedTime = millis => {
	let h = Math.floor(millis / (60 * 60 * 1000));
	millis %= (60 * 60 * 1000);
	let m = Math.floor(millis / (60 * 1000));
	millis %= (60 * 1000);
	let s = Math.floor(millis / 1000);
	millis %= 1000;
	
	let result = "";
	if (h > 0)      result += h      + " hours ";
	if (m > 0)      result += m      + " minutes ";
	if (s > 0)      result += s      + " seconds ";
	if (millis > 0) result += millis + " milliseconds";
	
	return result;
};

Formulae.toEchoServer = function(expression, alt, promises) {
	return expression.clone();
}

Formulae.buildExpressionForRemoteServer = function(index) {
	let block = null;
	
	for (let i = 0; i < index; ++i) {
		if (Formulae.handlers[i].type == Formulae.ROW_PERSISTENT) {
			if (block == null) {
				block = Formulae.createExpression("Programming.Block");
			}
			
			block.addChild(Formulae.handlers[i].expression.clone());
		}
	}
	
	if (block == null) {
		return Formulae.handlers[index].expression;
	}
	else {
		block.addChild(Formulae.handlers[index].expression.clone());
		return block;
	}
}

Formulae.toServer = async function(expression, remote, alt, promises) {
	let url = remote ? Formulae.remoteServers[Math.floor(Math.random() * Formulae.remoteServers.length)] : Formulae.localServer;
	if (alt) url += "/noanswer";
	
	return fetch(
		url,
		{
			method: "POST",
			headers: {
				"locale"  : Formulae.locale,
				"timezone": Formulae.timeZone
			},
			body: new XMLSerializer().serializeToString(await expression.toXML())
		}
	)
	.then(response => {
		if (!response.ok) throw Error();
		return response.text()
	})
	.then(
		text => Formulae.xmlToExpression(text, promises)
	)
	.catch(error => {
		return Formulae.createExpression(remote ? "Formulae.RemoteConnectionError" : "Formulae.LocalConnectionError");
	});
}

Formulae.onKeyDown = function(e) {
	if (Formulae.menu.style.visibility == "visible") {
		Formulae.menu.style.visibility = "hidden";
		e.preventDefault();
		return;
	}
	
	e = e || window.event;
	
	Formulae.clearHighlightedExpression();
	
	// ctrl+x or cmd+x pressed?
	if ((e.ctrlKey || e.metaKey) && e.key === "x") {
		if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
		Formulae.editionCut();
		return;
	}
	
	// ctrl+c or cmd+c pressed?
	if ((e.ctrlKey || e.metaKey) && e.key === "c") {
		Formulae.editionCopy();
		return;
	}
	
	// ctrl+v or cmd+v pressed?
	if ((e.ctrlKey || e.metaKey) && e.key === "v") {
		if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
		Formulae.editionPaste();
		return;
	}
	
	switch (e.key) {
		case "n":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.editionNumber();
			return;
		
		case "+":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			(e.altKey ? Formulae.editionAdditionAlt : Formulae.editionAddition)();
			return;
		
		case "-":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			(e.altKey ? Formulae.editionSubtractionAlt : Formulae.editionSubtraction)();
			return;
		
		case "_":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.editionNegative();
			return;
		
		case "*":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			(e.altKey ? Formulae.editionMultiplicationAlt : Formulae.editionMultiplication)();
			return;
		
		case "/":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition("Math.Arithmetic.Division", e.altKey);
			return;
		
		case "=":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition(e.altKey ? "Relation.Different" : "Relation.Equals", false);
			return;
		
		case ">":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition(e.altKey ? "Relation.GreaterOrEquals" : "Relation.Greater", false);
			return;
		
		case "<":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition(e.altKey ? "Relation.LessOrEquals" : "Relation.Less", false);
			return;
		
		case "a":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition("Logic.Conjunction", e.altKey);
			return;
		
		case "o":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition("Logic.Disjunction", e.altKey);
			return;
		
		case "N":
		case "¬":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.wrapperEdition("Logic.Negation");
			return;
		
		case "c":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition("Expression.Child", false);
			return;
		
		case "{":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.wrapperEdition("List.List");
			return;
		
		case "s":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.editionSymbol();
			return;
		
		case "l":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.wrapperEdition("Symbolic.Local");
			return;
		
		case "f":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.editionFunction();
			return;
		
		case '"':
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.editionString();
			return;
		
		case 't':
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.editionText();
			return;
		
		case 'b':
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.wrapperEdition("Programming.Block");
			return;
			
		case '^': // it does not work for dead keys keyboards
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition("Math.Arithmetic.Exponentiation", false);
			return;
		
		case "Backspace":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Expression.binaryEdition("Symbolic.Assignment", false);
			return;
		
		case "Escape":
			e.preventDefault(); // for Safari
			Formulae.editionEscape();
			return;
		
		case "Insert": // <insert>, <alt><insert>
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.editionInsert(e.altKey);
			//console.log(Formulae.sHandler.toString());
			return;
		
		case "Delete":
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.editionDelete();
			//console.log(Formulae.sHandler.toString());
			return;
		
		case "ArrowUp":
			Formulae.editionArrow(Expression.UP);
			return;
		
		case "ArrowDown":
			Formulae.editionArrow(Expression.DOWN);
			return;
		
		case "ArrowLeft":
			Formulae.editionArrow(Formulae.ltr ? Expression.PREVIOUS : Expression.NEXT);
			return;
		
		case "ArrowRight":
			Formulae.editionArrow(Formulae.ltr ? Expression.NEXT : Expression.PREVIOUS);
			return;
		
		case "Enter": // <enter>, <alt><enter>
			e.preventDefault();
			if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
			Formulae.onEnter(e.altKey);
			return;
		
		case " ":
			e.preventDefault();
			Formulae.editionAction();
			return;
		
		case "F1":
			e.preventDefault();
			Formulae.f1();
			return;
	}
}

// Appends a new expression at the end of the script
// It creates a new handler with the expression
// It creates the elements in the tree: A div with class 'input' or 'output' (containing a canvas), and appended into the container div
// It adds a mouseout, mousemove and click event listener to the canvas
// It DOES NOT call prepareDisplay() and display() on the new handler
// It returns the new handler

Formulae.addExpression = function(expression, type) {
	let div = document.createElement("div");
	div.classList.add("row");
	div.style.backgroundColor = (type == Formulae.ROW_INPUT ? "white" : (type == Formulae.ROW_OUTPUT ? "lightgray" : "wheat"));
	
	let canvas = document.createElement("canvas");
	div.appendChild(canvas);
	
	let handler = new ExpressionHandler(expression, canvas.getContext("2d"), type);
	
	// do not uncomment !!! (see below)
	// handler.prepareDisplay();
	// handler.display();
	
	Formulae.handlers.push(handler);
	handler.index = Formulae.handlers.length - 1;
	
	canvas.addEventListener("mouseout", function(event) {
		Formulae.mouseOut(handler);
	});
	
	canvas.addEventListener("mousemove", function(event) {
		Formulae.mouseMove(handler, event);
	});
	
	canvas.addEventListener("click", function(event) {
		Formulae.mouseClick(handler, event);
	});
	
	canvas.addEventListener("touchstart", function(event) {
		Formulae.tap(handler, event);
	});
	
	document.getElementById("container").appendChild(div);
	
	// https://bugs.webkit.org/show_bug.cgi?id=169922
	// it should be above (see comments)
	
	//handler.prepareDisplay();
	//handler.display();
	
	return handler;
}

// Inserts a new expression at a given position of the script
// It creates a new handler with the expression
// It creates the elements in the tree: A div with class 'input' or 'output' (containing a canvas), and appended into the container div
// It adds a mouseout, mousemove and click event listener to the canvas
// It DOES NOT call prepareDisplay() and display() on the new handler
// It returns the new handler

Formulae.insertExpression = function(expression, type, index) {
	let div = document.createElement("div");
	div.classList.add("row");
	div.style.backgroundColor = (type == Formulae.ROW_INPUT ? "white" : (type == Formulae.ROW_OUTPUT ? "lightgray" : "wheat"));
	
	let canvas = document.createElement("canvas");
	div.appendChild(canvas);
	
	let handler = new ExpressionHandler(expression, canvas.getContext("2d"), type);
	
	// do not uncomment !!! (see below)
	// handler.prepareDisplay();
	// handler.display();
	
	//Formulae.handlers.push(handler);
	//handler.index = Formulae.handlers.length - 1;
	Formulae.handlers.splice(index, 0, handler);
	for (let i = index, n = Formulae.handlers.length; i < n; ++i) {
		Formulae.handlers[i].index = i;
	}
	
	canvas.addEventListener("mouseout", function(event) {
		Formulae.mouseOut(handler);
	});
	
	canvas.addEventListener("mousemove", function(event) {
		Formulae.mouseMove(handler, event);
	});
	
	canvas.addEventListener("click", function(event) {
		Formulae.mouseClick(handler, event);
	});
	
	let container = document.getElementById("container");
	container.insertBefore(div, container.childNodes[index + 1]);
	
	// https://bugs.webkit.org/show_bug.cgi?id=169922
	// it should be above (see comments)
	
	//handler.prepareDisplay();
	//handler.display();
	
	return handler;
}

Formulae.deleteExpressions = function(index, count) {
	let container = document.getElementById("container");
	let div, canvas;
	
	for (let i = 0; i < count; ++i) {
		div = container. children[index];  // preventing obfuscation
		canvas = div. children[0];         // preventing obfuscation
		
		// remove canvas listeners MISSING
		div.removeChild(canvas);
		container.removeChild(div);
	}
	
	Formulae.handlers.splice(index, count);
	for (let i = index, n = Formulae.handlers.length; i < n; ++i) {
		Formulae.handlers[i].index = i;
	}
}

Formulae.deleteAllExpressions = function() {
	let container = document.getElementById("container");
	let div, canvas;
	
	while (Formulae.handlers.length > 0) {
		div = container. children[0]; // preventing obfuscation
		canvas = div. children[0];    // preventing obfuscation
		
		// remove canvas listeners MISSING
		div.removeChild(canvas);
		container.removeChild(div);
		
		Formulae.handlers.splice(Formulae.handlers.length - 1, 1);
	}
};

// options (optional):
//   caption: true   -> also show `name` as a visible caption beside the icon
//            string -> show this string as the caption instead (tooltip stays `name`)
// Captions are the exception, not the rule (glyph-first): use one only when the icon is
// faithful but the produced expression can't be inferred from it (e.g. Visualization.Key,
// horizontal/vertical arrays). Invisible wrappers should use a plain-text `image` instead.
Formulae.addEdition = function(spec, image, name, edition, options = {}) {
	let ul = document.getElementById("tree");
	let tokens = spec.split(".");
	let token;
	
	outer: for (let t = 0, T = tokens.length; t < T; ++t) {
		token = tokens[t];
		let liList = ul. children;                // preventing obfuscation
		
		for (let i = 0, n = liList.length; i < n; ++i) {
			let liChildren = liList[i]. children; // preventing obfuscation
			
			if (liChildren.length == 2 && liChildren[0].tagName == "SPAN" && liChildren[0].textContent == token && liChildren[1].tagName == "UL") {
				ul = liChildren[1];
				continue outer;
			}
		}
		
		let span = document.createElement("SPAN");
		span.className = "caret";
		span.textContent = token;
		span.addEventListener("click", function() {
			//this.parentElement.querySelector(".nested").classList.toggle("active");
			//this.classList.toggle("caret-down");
			
			span.parentElement.querySelector(".nested").classList.toggle("active");
			span.classList.toggle("caret-down");
		});
		
		let ul2 = document.createElement("UL");
		ul2.className = "nested";
		
		let newLi = document.createElement("LI");
		newLi.appendChild(span);
		newLi.appendChild(ul2);
		
		ul.appendChild(newLi);
		
		ul = ul2;
	}
	
	let img = null;
	if (image != null) {
		if (image.startsWith("<expression")) {
			img = document.createElement("IMG");
			let expression = Formulae.xmlToExpression(image, []);       // deserialize
			img.src = Formulae.renderExpressionSVGDataURL(expression);  // render to SVG data URL
		}
		else {
			//img.src = image;
			img = document.createElement("SPAN");
			img.textContent = image;
		}
	}
	
	let newLi = document.createElement("LI");
	newLi.className = "edition";
	if (name != null) newLi.title = name;  // glyph-first: the description is a hover tooltip, not a visible label
	newLi.addEventListener("click", () => {
		if (Formulae.sHandler.type == Formulae.ROW_OUTPUT) return Formulae.beep();
		Formulae.clearHighlightedExpression();
		edition();
	});

	if (img != null) newLi.appendChild(img);

	let caption = options.caption === true ? name : options.caption;
	if (caption != null && caption !== false && caption !== "") {
		let span = document.createElement("SPAN");
		span.className = "edition-caption";
		span.textContent = caption;
		newLi.appendChild(span);
	}

	ul.appendChild(newLi);
}

Formulae.addWrapperEditions = function(messages, path, prefix, leaves, options = {}) {
	leaves.forEach(leaf => {
		Formulae.addEdition(
			messages[ "path" + path ],
			`<expression tag="${prefix}.${leaf}"><expression tag="Visualization.Selected"><expression tag="Null"/></expression></expression>`,
			messages[ "leaf" + leaf],
			() => Expression.wrapperEdition(`${prefix}.${leaf}`),
			options
		);
	});
};

Formulae.addBinaryEdition = function(messages, path, leaf, tag, first = true, options = {}) {
	Formulae.addEdition(
		messages[ "path" + path ],
		first ?
		`<expression tag="${tag}"><expression tag="Visualization.Selected"><expression tag="Null"/></expression><expression tag="Null"/></expression>` :
		`<expression tag="${tag}"><expression tag="Null"/><expression tag="Visualization.Selected"><expression tag="Null"/></expression></expression>`,
		messages[ "leaf" + leaf ],
		() => Expression.binaryEdition(tag, !first),
		options
	);
};

Formulae.addBinaryEditions = function(messages, path, leaf1, leaf2, tag) {
	Formulae.addBinaryEdition(messages, path, leaf1, tag, true );
	Formulae.addBinaryEdition(messages, path, leaf2, tag, false);
};

// Icon for an edition whose current-selection slot is child 0: the produced expression
// rendered with child 0 highlighted (Visualization.Selected) and the remaining slots
// empty (Null). `attrs` supplies any serialized attributes the expression requires
// (e.g. Dimensions/ClosedDomain, Order) and is prefixed with a space by the caller.
// Used directly by packages whose editions don't fit addWrapperEditions/addBinaryEdition(s)
// (irregular arity, Function-notation previews, or a child-0 selection that isn't a simple
// wrapper) — formerly duplicated as a package-local `icon` helper across many edition.js files.

Formulae.icon = function(tag, n, attrs = "") {
	// NOTE: the returned value MUST begin on this same line as `return` — a bare `return`
	// followed by a newline triggers automatic semicolon insertion (`return;`), making this
	// function return undefined and every icon blank. Do not let a formatter split it.
	return `<expression tag="${tag}"${attrs}><expression tag="Visualization.Selected"><expression tag="Null"/></expression>`
		+ '<expression tag="Null"/>'.repeat(n - 1)
		+ '</expression>';
};

Formulae.addAction = function(tag, action) {
	let actions = Formulae.actionMap.get(tag);
	if (actions == null) {
		Formulae.actionMap.set(tag, [ action ]);
	}
	else {
		actions.push(action);
	}
}

/*
Formulae.doesFileExist = async function(url) {
	//let req = new XMLHttpRequest();
	//req.open("HEAD", url, false);
	//req.send();
	//return req.status == 200;
	
	let response = fetch(url, { method: "HEAD" }).then(response => {
		console.log(response);
		return response.status == 200;
	});
	
	let x = await response;
	console.log(x);
	return x;
};
*/

// returns: a promise that fulfills to a messages object

Formulae.loadMessages = async function(packageName) {
	let path;
	
	if (packageName === null) {
		path = "formulae/i18n/";
	}
	else {
		path = "packages/" + packageName + "/i18n/";
	}
	
	let response = await fetch(path + "messages_" + Formulae.locale + ".json");
	if (response.status != 200) {
		response = await fetch(path + "messages_" + Formulae.locale.substring(0, 2) + ".json");
		if (response.status != 200) {
			response = await fetch(path + "messages.json");
			if (response.status != 200) {
				//throw "Error loading messages";
				return null;
			}
		}
	}
	
	return await response.json();
}

Formulae.home = function() {
	window.open("/?article=Main_page");
};

Formulae.newFile = function() {
	Formulae.deleteAllExpressions();
	Formulae.fileName = null;
	
	let expression = new Expression.Null();
	let handler = Formulae.addExpression(expression, Formulae.ROW_INPUT);
	handler.prepareDisplay();
	handler.display();
	
	if (Formulae.readMode) {
		Formulae.toggleMode();
	}
	else {
		Formulae.setSelected(handler, expression, false);
	}
	
	ExpressionHandler.clearGlobalScope();
}

Formulae.openFile = function(e) {
	let file = e.target.files[0];
	if (!file) return;
	
	Formulae.fileName = file.name;
	console.log(file.name);
	
	let reader = new FileReader();
	reader.onload = async function(e) {
		Formulae.deleteAllExpressions();
		
		//let promises = Formulae.xmlToScript(e.target.result);
		//if (promises.length == 0) {
		//	Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
		//}
		//else {
		//	Promise.all(promises).then(() => {
		//		Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
		//	});
		//}
		
		await Formulae.xmlToScript(e.target.result);

		if (!Formulae.readMode) {
			Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
		}

		// TODO set new title
	};
	
	reader.readAsText(file);
	
	// in order to the change event can be fired with the same file
	document.getElementById("file-input").value = "";
	
	ExpressionHandler.clearGlobalScope();
}

// https://stackoverflow.com/questions/30106476/using-javascripts-atob-to-decode-base64-doesnt-properly-decode-utf-8-strings

Formulae.pull = async function() {
	let repository = window.localStorage.getItem("gitHubRepository");
	let branch     = window.localStorage.getItem("gitHubBranch");
	let path       = window.localStorage.getItem("gitHubPath");
	let owner      = window.localStorage.getItem("gitHubOwner");
	let auth       = window.localStorage.getItem("gitHubAuth");
	
	let json = await (await fetch(
		`https://api.github.com/repos/${owner}/${repository}/contents/${path}?ref=${branch}`,
		{
			method: 'GET',
			headers: {
				Accept: 'application/vnd.github+json',
				Authorization: `Bearer ${auth}`
			}
		}
	)).json();
	
	Formulae.lastDigest = json.sha;
	
	//let xml = atob(json.content);
	let xml = decodeURIComponent(
		atob(json.content).split('').map(
			c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)
		).join('')
	);
	
	Formulae.deleteAllExpressions();
	
	await Formulae.xmlToScript(xml);

	if (!Formulae.readMode) {
		Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
	}
}

Formulae.push = async function() {
	let repository = window.localStorage.getItem("gitHubRepository");
	let branch     = window.localStorage.getItem("gitHubBranch");
	let path       = window.localStorage.getItem("gitHubPath");
	let owner      = window.localStorage.getItem("gitHubOwner");
	let auth       = window.localStorage.getItem("gitHubAuth");
	
	let xmlDocument = await Formulae.scriptToXML();
	let xml = Formulae.formatXML(new XMLSerializer().serializeToString(xmlDocument));
	
	let base64 = btoa(
		encodeURIComponent(xml).
		replace(
			/%([0-9A-F]{2})/g,
			(match, p1) => String.fromCharCode('0x' + p1)
		)
	);
	
	//console.log(xml);
	
	const json = await (await fetch(
		`https://api.github.com/repos/${owner}/${repository}/contents/${path}`,
		{
			method: 'PUT',
			headers: {
				Accept: 'application/vnd.github+json',
				Authorization: `Bearer ${auth}`
			},
			body: JSON.stringify({
				message : "Updated with Fōrmulæ",
				content : base64,
				sha     : Formulae.lastDigest,
				branch  : branch
			}),
		}
	)).json();
	
	Formulae.lastDigest = json.content.sha;
	
	alert("Script saved");
}

// https://stackoverflow.com/questions/376373/pretty-printing-xml-with-javascript

Formulae.formatXML = function(xml, tab = '\t') {
	let formatted = '', indent= '';
	xml.split(/>\s*</).forEach(function(node) {
		if (node.match(/^\/\w/)) indent = indent.substring(tab.length); // decrease indent by one 'tab'
		formatted += indent + '<' + node + '>\r\n';
		if (node.match(/^<?\w[^>]*[^\/]$/)) indent += tab;              // increase indent
	});
	
	return formatted.substring(1, formatted.length - 3);
}

Formulae.saveFile = async function(e) {
	let xmlDocument = await Formulae.scriptToXML();
	
	let blob = new Blob([ Formulae.formatXML(new XMLSerializer().serializeToString(xmlDocument)) ], { type: 'text/xml' });
	
	let a = document.createElement('a');
	//a.download = (Formulae.fileName != null ? Formulae.fileTitle : 'download') + ".formulae";
	a.download = (Formulae.fileName != null ? Formulae.fileName : 'download.formulae');
	a.href = window.URL.createObjectURL(blob);
	a.textContent = 'Download ready';
	a.style = 'display:none';
	a.click(); 
}

Formulae.print = function() { // TODO
}

Formulae.fillFileInfo = function() {
	let f;
	
	f = Formulae.parameters.get("script");
	if (f !== null) {
		f = "content/" + f;
	}
	else { // backward compatibility, specially Rosetta code
		f = Formulae.parameters.get("example");
		if (f !== null) {
			f = "content/examples/" + f;
		}
	}
	
	if (f == null) {
		f = "content/articles/Main_page";
	}
	
	//f = f.replaceAll('_', ' ') + ".formulae";
	f = f.replace(/\_/g, ' ');
	
	Formulae.fileName = f + '.formulae?' + (new Date()).getTime();
	Formulae.fileTitle = f.substring(f.indexOf("/") + 1);
	
	document.title = Formulae.fileTitle;
}

Formulae.loadFile = async () => {
	let response = await fetch(Formulae.fileName);
	if (!response.ok) {
		Formulae.fileName = "content/articles/404.formulae?" + (new Date()).getTime();
		response = await fetch(Formulae.fileName);
	}
	
	let xml = await response.text();
	await Formulae.xmlToScript(xml);

	if (!Formulae.readMode) {
		Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
	}

	if (Formulae.fileName != "Main page.formulae") {
		let description = "Fōrmulæ - " + Formulae.fileTitle;
		document.title = description;
		document.head.children.namedItem('description').content = description;
	}
	
	/*
	fetch(Formulae.fileName)
	.then(result => {
		if (!result.ok) {
			//throw new Error(Formulae.messages.labelFileNotFound);
			throw new Error;
		}
		
		return result.text();
	})
	.then(xml => {
		//try {
			//Formulae.xmlToScript(text);
			//Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
			
			let promises = Formulae.xmlToScript(xml);
			if (promises.length == 0) {
				Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
			}
			else {
				Promise.all(promises).then(() => {
					Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
				});
			}
			
			if (Formulae.fileName != "Main page.formulae") {
				let description = "Fōrmulæ - " + Formulae.fileTitle;
				document.title = description;
				document.head. children.namedItem('description').content = description;
			}
		//}
		//catch (err) {
		//	console.error(err);
		//	alert(err);
		//}
	//});
	})
	.catch (error => {
		//let expression = new Expression.Null();
		//let handler = Formulae.addExpression(expression, Formulae.ROW_INPUT);
		//handler.prepareDisplay();
		//handler.display();
		//Formulae.setSelected(handler, expression, false);
		
		//alert(error);
		
		//window.location.href = "/404";
	});
	*/
}

Formulae.xmlToCrawling = function(element, container) {
	switch (element.getAttribute("tag")) {
		case "String.Text": {
			let span = document.createElement("span");
			span.innerHTML = element.getAttribute("Value").replace(/[\u00A0-\u9999<>\&]/g, i => '&#' + i.charCodeAt(0) + ';') + ' ';
			container.appendChild(span);
			return;
		}
		
		case "String.String": {
			let code = document.createElement("code");
			code.innerHTML = element.getAttribute("Value").replace(/[\u00A0-\u9999<>\&]/g, i => '&#' + i.charCodeAt(0) + ';') + ' ';
			container.appendChild(code);
			return;
		}
		
		case "Internet.Hyperlink": {
			let a = document.createElement("a");
			a.href = element.getAttribute("Value");
			a.innerHTML = element.getAttribute("Description").replace(/[\u00A0-\u9999<>\&]/g, i => '&#' + i.charCodeAt(0) + ';') + ' ';
			container.appendChild(a);
			return;
		}
		
		case "Graphics.RasterGraphics": {
			let p = document.createElement("p");
			let img = document.createElement("img");
			img.src = "data:image/png;base64," + element.getAttribute("Value");
			img.alt = element.getAttribute("Description") ?? "";
			container.appendChild(p);
			p.appendChild(img);
			return;
		}
		
		case "Typesetting.Paragraph": {
			let p = document.createElement("p");
			container.appendChild(p);
			container = p;
		}
	}
	
	for (let i = 0, n = element.childElementCount; i < n; ++i) {
		Formulae.xmlToCrawling(element.children[i], container);
	}
}

Formulae.outputForCrawling = function() {
	fetch(Formulae.fileName)
	.then(result => {
		if (!result.ok) {
			throw new Error;
		}
		
		return result.text();
	})
	.then(xmlText => {
		let parser = new DOMParser();
		let doc = parser.parseFromString(xmlText, "text/xml");
		let body = document.createElement("body");
		Formulae.xmlToCrawling(doc.documentElement, body);
		document.body = body;
	})
	.catch (error => {
		window.location.href = "/404";
	});
}

Formulae.outputForText = function() {
	fetch(Formulae.fileName)
	.then(result => {
		if (!result.ok) {
			throw new Error;
		}
		
		return result.text();
	})
	.then(xmlText => {
		document.body.innerHTML = '<pre>' + xmlText.replaceAll("<", "&lt;").replaceAll(">", "&gt;") + "</pre>";
	})
	.catch (error => {
		window.location.href = "/404";
	});
}

Formulae.toggleMode = async function() {
	if (Formulae.readMode) {
		// entering edit mode: load the deferred edition + reducer resources and build the
		// panel (once). Awaited so the sidebar appears already populated rather than empty.
		await Formulae.ensureEditResources();
	}

	Formulae.readMode = !Formulae.readMode;
	let display = Formulae.readMode ? "none" : "block";
	
	[
		"button-home",
		"button-save",
		//"button-pull", "button-push",
		"button-cut", "button-copy", "button-paste",
		"button-ins-after", "button-ins-before", "button-delete",
		"button-change-type", "button-execute_sticky",
		"button-tools", "button-settings", "button-converse", "button-compute", "button-new-conversation"
	].forEach(element => {
		document.getElementById(element).style.display = display;
	});
	
	document.getElementById("sidebar").style.width = Formulae.readMode ? "0px" : "300px";
	document.getElementById("dragbar").style.left = Formulae.readMode ? "0px" : "301px";
	document.getElementById("main").style.left = Formulae.readMode ? "0px" : "308px";
	
	document.getElementById("main").style.bottom = Formulae.readMode ? "0px" : "50px";
	document.getElementById("footer").style.height = Formulae.readMode ? "0px" : "50px";
	
	document.getElementById("sidebar").style.display = display;
	document.getElementById("dragbar").style.display = display;
	document.getElementById("footer").style.display = display;
	
	document.getElementById("button-mode").innerHTML = Formulae.readMode ? "Edit&nbsp;/&nbsp;run" : "Exit&nbsp;edit&nbsp;/&nbsp;run";
	
	if (Formulae.readMode) {
		Formulae.clearSelected();
	}
	else {
		Formulae.setSelected(Formulae.handlers[0], Formulae.handlers[0].expression.moveTo(Expression.DOWN), false);
	}
	
	document.getElementById("main").focus();
};

// Known web crawlers and bots. Add new entries here as needed.
Formulae.CRAWLER_USER_AGENTS = new RegExp(
	"bot|spider|crawl|" +                                                                                                        // generic
	"APIs-Google|AdsBot|Googlebot|mediapartners|Google Favicon|FeedFetcher|Google-Read-Aloud|DuplexWeb-Google|googleweblight|" + // Google
	"bing|yandex|baidu|duckduck|yahoo|ecosia|ia_archiver|" +                                                                     // other search engines
	"facebook|instagram|pinterest|reddit|slack|twitter|whatsapp|youtube|" +                                                      // social media
	"semrush",                                                                                                                   // other
	"i"
);

Formulae.start = async function() {
	Formulae.fillFileInfo();
	
	// special output for crawling
	
	if (Formulae.CRAWLER_USER_AGENTS.test(navigator.userAgent)) {
		Formulae.outputForCrawling();
		return;
	}
	
	// special output for textual format
	
	if (Formulae.parameters.get("format") === "text") {
		Formulae.outputForText();
		return;
	}
	
	// Normal flow
	
	Formulae.loadPreferences();
	
	Formulae.main = document.getElementById("main");
	Formulae.menu = document.getElementById("menu");
	Formulae.modal = document.getElementById("mymodal");
	Formulae.modalContent = document.getElementById("modalContent");
	Formulae.s_info = document.getElementById("s_info");
	Formulae.h_info = document.getElementById("h_info");
	
	Formulae.setExpression(null, "Null",                             Expression.Null);
	Formulae.setExpression(null, "Error",                            Expression.ErrorExpression);
	Formulae.setExpression(null, "Undefined",                        Expression.Undefined);
	Formulae.setExpression(null, "Formulae.WaitingExpression",       Formulae.WaitingExpressionClass);
	Formulae.setExpression(null, "Formulae.WaitingCancelExpression", Formulae.WaitingCancelExpression);
	Formulae.setExpression(null, "Formulae.LocalConnectionError",    Formulae.LocalConnectionErrorClass);
	Formulae.setExpression(null, "Formulae.RemoteConnectionError",   Formulae.RemoteConnectionErrorClass);
	Formulae.setExpression(null, "Formulae.QuotaExceeded",           Formulae.QuotaExceededClass);
	
	//////////////////////////////////////////////////////////////
	
	document.addEventListener("keydown", e => {
		if (Formulae.readMode) {
			return;
		}
		
		// preventing scroll using arrow keys
		if ([ "ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown" ].includes(e.key)) {
			e.preventDefault();
		}
		
		Formulae.onKeyDown(e);
	}, false);
	
	/////////////////
	// mouse wheel //
	/////////////////
	
	document.addEventListener("wheel", Formulae.mouseWheel);
	
	///////////
	// Modal //
	///////////
	
	Formulae.modal.addEventListener("keydown", event => {
		if (event.key === 'Escape') {
			event.preventDefault(); // for Safari
			Formulae.modal.style.display = "none";
		}
		event.stopPropagation();
	});
	
	//Formulae.modal.addEventListener("keydown", e => event.stopPropagation(), true);
	
	/////////////
	// buttons //
	/////////////
	
	document.getElementById("button-home").addEventListener("click", () => Formulae.home());
	
	document.getElementById("button-new") .addEventListener("click", () => Formulae.newFile());
	document.getElementById("button-open").addEventListener("click", () => document.getElementById("file-input").click());
	document.getElementById("file-input") .addEventListener("change", e => Formulae.openFile(e), false);
	document.getElementById("button-save").addEventListener("click", () => Formulae.saveFile());
	
	/*
	document.getElementById("button-pull").addEventListener("click", () => Formulae.pull());
	document.getElementById("button-push").addEventListener("click", () => Formulae.push());
	*/
	
	document.getElementById("button-cut")  .addEventListener("click", () => Formulae.editionCut());
	document.getElementById("button-copy") .addEventListener("click", () => Formulae.editionCopy());
	document.getElementById("button-paste").addEventListener("click", () => Formulae.editionPaste());
	
	document.getElementById("button-ins-after") .addEventListener("click", () => Formulae.editionInsertRowAfter());
	document.getElementById("button-ins-before").addEventListener("click", () => Formulae.editionInsertRowBefore());
	document.getElementById("button-delete")    .addEventListener("click", () => Formulae.editionDeleteRow());
	
	document.getElementById("button-change-type")   .addEventListener("click", () => Formulae.changeType());
	document.getElementById("button-execute_sticky").addEventListener("click", () => Formulae.sendSticky());
	
	document.getElementById("button-tools")   .addEventListener("click", () => Formulae.Tools.showTools());
	document.getElementById("button-settings").addEventListener("click", () => Formulae.Settings.showSettings());
	
	document.getElementById("button-mode").addEventListener("click", () => Formulae.toggleMode());
	
	document.getElementById("button-converse").addEventListener("click", () => Formulae.setCompute(false));
	document.getElementById("button-compute").addEventListener("click", () => Formulae.setCompute(true));
	document.getElementById("button-new-conversation").addEventListener("click", () => Formulae.toggleConversationStart());
	
	//////////////
	// drag bar //
	//////////////
	
	let dragBar = document.getElementById("dragbar");
	let dragging = false;
	
	function drag(e) {
		if (e.pageX >= 50 && e.pageX <= (document.documentElement.clientWidth - 50)) {
			if (Formulae.ltr) {
				document.getElementById("sidebar").style.width = (e.pageX + 2) + "px";
				document.getElementById("dragbar").style.left = (e.pageX + 2) + "px";
				document.getElementById("main").style.left = (e.pageX + 9) + "px";
			}
			else {
				let x = document.documentElement.clientWidth - e.pageX;
				document.getElementById("sidebar").style.width = (x + 2) + "px";
				document.getElementById("dragbar").style.right = (x + 2) + "px";
				document.getElementById("main").style.right = (x + 9) + "px";
			}
		}
	}
	
	dragBar.addEventListener("mousedown", function(e) {
		e.preventDefault();
		dragging = true;
		document.addEventListener("mousemove", drag);
	});
	
	document.addEventListener("mouseup", function(e) {
		if (dragging) {
			document.removeEventListener("mousemove", drag);
			dragging = false;
		}
	});
	
	////////////////////////
	// resizing work area //
	////////////////////////
	
	//window.addEventListener("resize", Formulae.refreshTypesettingHandlers);
	new ResizeObserver(() => {
		if (Formulae.lastWidth != Formulae.main.clientWidth) {
			Formulae.lastWidth = Formulae.main.clientWidth;
			Formulae.refreshTypesettingHandlers();
		}
	}).observe(Formulae.main);
	
	/////////////////
	// right click //
	/////////////////
	
	//if (document.addEventListener) {
		Formulae.main.addEventListener(
			'contextmenu',
			function(e) {
				if (Formulae.readMode) {
					return;
				}
				
				if (Formulae.menu.style.visibility == "visible") {
					Formulae.menu.style.visibility = "hidden";
				}
				else {
					if (Formulae.hExpression == null) {
						Formulae.beep();
					}
					else {
						if (Formulae.hExpression != Formulae.sExpression) {
							Formulae.setSelected(Formulae.hHandler, Formulae.hExpression, true);
						}
						
						Formulae.prepareMenu();
						
						let x = e.clientX;
						let y = e.clientY;
						Formulae.menu.style.top = 0;
						Formulae.menu.style.left = 0;
						//if (x + Formulae.menu.offsetWidth  > Formulae.main.innerWidth ) x = Formulae.main.innerWidth  - Formulae.menu.offsetWidth;
						//if (y + Formulae.menu.offsetHeight > Formulae.main.innerHeight) y = Formulae.main.innerHeight - Formulae.menu.offsetHeight;
						if (x + Formulae.menu.offsetWidth  > Formulae.main.parentElement.clientWidth ) x = Formulae.main.parentElement.clientWidth  - Formulae.menu.offsetWidth;
						if (y + Formulae.menu.offsetHeight > Formulae.main.parentElement.clientHeight) y = Formulae.main.parentElement.clientHeight - Formulae.menu.offsetHeight;
						Formulae.menu.style.left = x + "px";
						Formulae.menu.style.top  = y + "px";
						Formulae.menu.style.visibility = "visible";
					}
				}
				
				e.preventDefault();
			},
			false
		);
	//} 
	//else {
	//	document.attachEvent('oncontextmenu', function() { // <-- why ?
	//		alert("You've tried to open context menu2");
	//		window.event.returnValue = false;
	//	});
	//}
	
	document.addEventListener(
		'click',
		function(e) {
			if (Formulae.menu.style.visibility == "visible") {
				Formulae.menu.style.visibility = "hidden";
			}
		},
		false
	);
	
	document.addEventListener(
		'dblclick',
		function(e) {
			if (Formulae.readMode) {
				return;
			}
			
			if (Formulae.menu.style.visibility == "visible") {
				Formulae.menu.style.visibility = "hidden";
			}
			else {
				if (Formulae.hExpression == null) {
					Formulae.beep();
				}
				else {
					if (Formulae.hExpression != Formulae.sExpression) {
						Formulae.setSelected(Formulae.hHandler, Formulae.hExpression, true);
					}
					
					Formulae.prepareMenu();
					
					let x = e.clientX;
					let y = e.clientY;
					Formulae.menu.style.top = 0;
					Formulae.menu.style.left = 0;
					//if (x + Formulae.menu.offsetWidth  > Formulae.main.innerWidth ) x = Formulae.main.innerWidth  - Formulae.menu.offsetWidth;
					//if (y + Formulae.menu.offsetHeight > Formulae.main.innerHeight) y = Formulae.main.innerHeight - Formulae.menu.offsetHeight;
					if (x + Formulae.menu.offsetWidth  > Formulae.main.parentElement.clientWidth ) x = Formulae.main.parentElement.clientWidth  - Formulae.menu.offsetWidth;
					if (y + Formulae.menu.offsetHeight > Formulae.main.parentElement.clientHeight) y = Formulae.main.parentElement.clientHeight - Formulae.menu.offsetHeight;
					Formulae.menu.style.left = x + "px";
					Formulae.menu.style.top  = y + "px";
					Formulae.menu.style.visibility = "visible";
				}
			}
			
			e.preventDefault();
		},
		false
	);
	
	// tree && messages
	
	//window.addEventListener("unhandledrejection", event => event.preventDefault(), false); // does not work
	
	//await Formulae.loadRefreshLocalization(true); // first time
	
	Formulae.setOrientation();
	
	const packagesConfig = await fetch("packages.json").then(r => r.json());
	for (const p of packagesConfig.packages) {
		Formulae.packages.set(p.name, new Formulae.PackageInfo(p.description, p.required, p.commonRequired));
	}
	
	Formulae.messages = await Formulae.loadMessages(null);
	Formulae.setLocalizationCodes();
	
	if (Formulae.scriptAtStart) {
		// view mode: loadFile → xmlToScript loads only the view resources (expressions);
		// edition/reducer resources are deferred until the user first enters edit mode
		await Formulae.loadFile(); // if any
	}
	else {
		await Formulae.loadViewResources();
		Formulae.newFile();   // a blank document enters edit mode (newFile → toggleMode), which loads the edit resources
	}
	
	//if (!Formulae.supportsMouse()) {
	//	alert("x");
	//}
	
	document.getElementById("main").focus();
}

/*
Formulae.supportsMouse = function() {
	//try{
	//	document.createEvent("MouseEvent");
	//	return true;
	//}
  	//catch(e) {
	//	return false;
	//}
	
	return !('ontouchstart' in document.documentElement);
}
*/

Formulae.prepareMenu = function() {
	while (Formulae.menu.firstChild) {
		Formulae.menu.removeChild(Formulae.menu.lastChild);
	}
	
	let actions = Formulae.actionMap.get(Formulae.sExpression.getTag());
	let n = 0;
	let span;
	
	if (actions != null) {
		n = actions.length;
		
		for (let i = 0; i < n; ++i) {
			span = document.createElement("span");
			span.innerHTML = actions[i].getDescription();
			span.onclick = () => { setTimeout(actions[i].doAction, 10) };
			Formulae.menu.appendChild(span);
		}
	}
	
	if (n > 0) {
		span = document.createElement("hr");
		Formulae.menu.appendChild(span);
	}
	
	if (Formulae.sHandler.type == Formulae.ROW_INPUT) {
		span = document.createElement("span");
		span.innerHTML = "Cut";
		span.onclick = Formulae.editionCut;
		Formulae.menu.appendChild(span);
	}
	
	span = document.createElement("span");
	span.innerHTML = "Copy";
	span.onclick = Formulae.editionCopy;
	Formulae.menu.appendChild(span);
	
	if (Formulae.sHandler.type == Formulae.ROW_INPUT) {
		span = document.createElement("span");
		span.innerHTML = "Paste";
		span.onclick = Formulae.editionPaste;
		Formulae.menu.appendChild(span);
	}
};

Formulae.loadPreferences = function() {
	Formulae.locale = Formulae.parameters.get("locale");
	if (Formulae.locale == null || Formulae.locales[Formulae.locale] === undefined) {
		Formulae.locale = window.localStorage.getItem("locale");
		if (Formulae.locale == null || Formulae.locales[Formulae.locale] === undefined) {
			Formulae.locale = navigator.language;
			if (Formulae.locale == null || Formulae.locales[Formulae.locale] === undefined) {
				Formulae.locale = "en-US";
			}
		}
	}
	
	Formulae.timeZone = Formulae.parameters.get("timeZone");
	if (Formulae.timeZone == null || Formulae.timeZones[Formulae.timeZone] === undefined) {
		Formulae.timeZone = window.localStorage.getItem("timeZone");
		if (Formulae.timeZone == null || Formulae.timeZones[Formulae.timeZone] === undefined) {
			Formulae.timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
			if (Formulae.timeZone == null || Formulae.timeZones[Formulae.timeZone] === undefined) {
				Formulae.timeZone = "UTC";
			}
		}
	}
	
	Formulae.fontSize = parseInt(Formulae.parameters.get("fontSize"));
	if (Formulae.fontSize == null || isNaN(Formulae.fontSize) || Formulae.fontSize < 6) {
		Formulae.fontSize = parseInt(window.localStorage.getItem("fontSize"));
		if (Formulae.fontSize == null || isNaN(Formulae.fontSize) || Formulae.fontSize < 6) {
			Formulae.fontSize = 16;
		}
	}
};

Formulae.savePreferences = function() {
	window.localStorage.setItem("locale", Formulae.locale);
	window.localStorage.setItem("timeZone", Formulae.timeZone);
	window.localStorage.setItem("fontSize", Formulae.fontSize);
	
	alert(Formulae.messages.labelSettingsSaved);
};

// View-mode resources: messages, commons, and expressions (how expressions are defined and
// visualized). These are all the app needs to display a document. Editions and reducers are
// loaded separately and lazily — see loadEditResources / ensureEditResources.
Formulae.loadViewResources = async () => {
	let packagesArray = Array.from(Formulae.packages);
	let promises;
	
	///////////////////////
	// messages, commons //
	///////////////////////
	
	promises = [];
	packagesArray.map(async p => {
		let packageName = p[0];
		let packageInfo = p[1];
		
		if (packageInfo.required) {
			if (packageInfo.messages === null) {
				let promise = Formulae.loadMessages(packageName);
				promises.push(promise);
				promise.then(messages => {
					packageInfo.messages = messages;
					console.log(packageName + " MESSAGES DONE");
				});
			}
			
			if (packageInfo.commonRequired && packageInfo.common === null) {
				let fileName = "../packages/" + packageName + "/common.js";
				let promise = import(fileName);
				promises.push(promise);
				promise.then(module => {
					packageInfo.common = module[Object.keys(module)[0]];
					console.log(packageName + " COMMON DONE");
				});
			}
		}
	});
	
	await Promise.all(promises);
	
	/////////////////
	// expressions //
	/////////////////
	
	promises = [];
	packagesArray.map(async p => {
		let packageName = p[0];
		let packageInfo = p[1];
		
		if (packageInfo.required) {
			let fileName = "../packages/" + packageName + "/expression.js";
			if (packageInfo.classExpression === null) {
				let promiseExpression = import(fileName);
				promises.push(promiseExpression);
				promiseExpression.then(module => {
					packageInfo.classExpression = module[Object.keys(module)[0]];
					packageInfo.classExpression.messages = packageInfo.messages;
					packageInfo.classExpression.common = packageInfo.common;
					packageInfo.classExpression.setExpressions(packageName);
					console.log(packageName + " EXPRESSIONS DONE");
				});
			}
		}
	});
	
	await Promise.all(promises);
};

// Deferred edit-mode resources: editions (menu icons + context actions) and reducers.
// Loaded lazily the first time the user enters edit mode — building the panel's SVG icons is
// the slow part of startup, and view mode needs none of it. Idempotent: only imports the
// resources of packages not yet loaded, so re-entering edit mode is a cheap no-op, and a
// package that becomes required later (a file pulls it in, or the settings loader) is picked
// up on the next call. The edition panel is (re)built once, in deterministic order, by
// loadReloadEditions — not per-import — so icons render exactly once.
Formulae.loadEditResources = async () => {
	let packagesArray = Array.from(Formulae.packages);
	let promises = [];
	let newEditions = false;

	packagesArray.map(async p => {
		let packageName = p[0];
		let packageInfo = p[1];

		if (packageInfo.required) {
			if (packageInfo.classEdition === null) {
				newEditions = true;
				let promiseEdition = import("../packages/" + packageName + "/edition.js");
				promises.push(promiseEdition);
				promiseEdition.then(module => {
					packageInfo.classEdition = module[Object.keys(module)[0]];
					packageInfo.classEdition.messages = packageInfo.messages;
					packageInfo.classEdition.common = packageInfo.common;
					packageInfo.classEdition.setActions();   // editions themselves are built by loadReloadEditions below
					console.log(packageName + " EDITIONS DONE");
				});
			}

			if (packageInfo.classReduction === null) {
				let promiseReduction = import("../packages/" + packageName + "/reduction.js");
				promises.push(promiseReduction);
				promiseReduction.then(module => {
					packageInfo.classReduction = module[Object.keys(module)[0]];
					packageInfo.classReduction.messages = packageInfo.messages;
					packageInfo.classReduction.common = packageInfo.common;
					console.log(packageName + " REDUCERS DONE");
				});
			}
		}
	});

	await Promise.all(promises);

	// reducers, in package order to guarantee their load order
	for (let p of packagesArray) {
		let packageName = p[0];
		let packageInfo = p[1];

		if (packageInfo.required && !packageInfo.reducersSet) {
			packageInfo.classReduction.setReducers();
			packageInfo.reducersSet = true;
			console.log(packageName + " REDUCERSET DONE");
		}
	}

	// build the edition panel once, in deterministic order, only if new editions were loaded
	if (newEditions) Formulae.loadReloadEditions();
};

// Idempotent, serialized gate for the deferred resources: concurrent triggers (entering edit
// mode, a file loading a package while already editing) await the same run rather than
// double-importing — which would double-register context actions and reducers.

Formulae.editResourcesReady = Promise.resolve();

Formulae.ensureEditResources = function() {
	return Formulae.editResourcesReady = Formulae.editResourcesReady
		.catch(() => {})   // a failed prior run must not wedge the chain
		.then(() => Formulae.loadEditResources());
};

Formulae.loadReloadEditions = () => {
	console.log("Loading editions")
	document.getElementById("tree").innerHTML = '';
	
	Formulae.packages.forEach((packageInfo, packageName) => {
		if (packageInfo.classEdition !== null) {
			console.log("set editions for " + packageName);
			//packageInfo.module.setEditions();
			packageInfo.classEdition.setEditions();
		}
	});
}

Formulae.setLocalizationCodes = () => {
	Formulae.languageCodes.sort((c1, c2) => Formulae.messages["language_" + c1].localeCompare(Formulae.messages["language_" + c2], Formulae.locale));
	Formulae.countryCodes.sort((c1, c2) => Formulae.messages["country_" + c1].localeCompare(Formulae.messages["country_" + c2], Formulae.locale));
	
	Formulae.scriptCodes = Object.keys(Formulae.scripts);
	Formulae.scriptCodes.sort((c1, c2) => Formulae.messages["script_" + c1].localeCompare(Formulae.messages["script_" + c2], Formulae.locale));
	
	Formulae.numeralCodes = Object.keys(Formulae.numerals);
	Formulae.numeralCodes.sort((c1, c2) => Formulae.messages["numeral_" + c1].localeCompare(Formulae.messages["numeral_" + c2], Formulae.locale));
	
	Formulae.calendarCodes.sort((c1, c2) => Formulae.messages["calendar_" + c1].localeCompare(Formulae.messages["calendar_" + c2], Formulae.locale));
	
	Formulae.localeCodes = Object.keys(Formulae.locales);
	Formulae.localeCodes.sort((c1, c2) => Formulae.getLocaleName(c1).localeCompare(Formulae.getLocaleName(c2), Formulae.locale));
}

Formulae.loadRefreshLocalization = async function(firstTime) {
	Formulae.setOrientation();
	
	if (firstTime) {
		Formulae.messages = await Formulae.loadMessages(null);
	}
	
	/*
	Formulae.languageCodes.sort((c1, c2) => Formulae.messages["language_" + c1].localeCompare(Formulae.messages["language_" + c2], Formulae.locale));
	Formulae.countryCodes.sort((c1, c2) => Formulae.messages["country_" + c1].localeCompare(Formulae.messages["country_" + c2], Formulae.locale));
	
	Formulae.scriptCodes = Object.keys(Formulae.scripts);
	Formulae.scriptCodes.sort((c1, c2) => Formulae.messages["script_" + c1].localeCompare(Formulae.messages["script_" + c2], Formulae.locale));
	
	Formulae.numeralCodes = Object.keys(Formulae.numerals);
	Formulae.numeralCodes.sort((c1, c2) => Formulae.messages["numeral_" + c1].localeCompare(Formulae.messages["numeral_" + c2], Formulae.locale));
	
	Formulae.calendarCodes.sort((c1, c2) => Formulae.messages["calendar_" + c1].localeCompare(Formulae.messages["calendar_" + c2], Formulae.locale));
	
	Formulae.localeCodes = Object.keys(Formulae.locales);
	Formulae.localeCodes.sort((c1, c2) => Formulae.getLocaleName(c1).localeCompare(Formulae.getLocaleName(c2), Formulae.locale));
	*/
	
	Formulae.setLocalizationCodes();
	
	if (firstTime) {
		/*
		Array.from(Formulae.defaultModules, (moduleName, i) => {
			let name = Object.keys(modules[i])[0];
			
			modules[i][name].setExpressions(moduleName);
			modules[i][name].setEditions();
			modules[i][name].setActions();
		});
		*/
		
		//await Formulae.loadModules();
		
		await Formulae.loadFile(); // if any
	}
	else {
		Formulae.loadReloadEditions();   // safe no-op in view mode (no editions loaded); rebuilds with the new locale in edit mode

		Formulae.refreshHandlers();
	}
};

Formulae.setOrientation = function() {
	//let ltr = Formulae.scripts[Formulae.locales[Formulae.locale][2]];
	let ltr = true;
	
	if (Formulae.ltr != ltr) {
		Formulae.ltr = ltr;
		
		let sideBar = document.getElementById("sidebar");
		let main = document.getElementById("main");
		let dragBar = document.getElementById("dragbar");	
		
		if (Formulae.ltr) {
			sideBar.style.left = "0px";
			sideBar.style.right = "auto";
			//sideBar.style.width = "300px";
			
			main.style.left = "308px";
			main.style.right = "0px";
			
			document.body.setAttribute('dir', 'ltr');
			
			dragBar.style.left = "301px";
			dragBar.style.right = "auto";
		}
		else {
			sideBar.style.left = "auto";
			sideBar.style.right = "0px";
			//sideBar.style.width = "300px";
			
			main.style.left = "0px";
			main.style.right = "308px";
			
			document.body.setAttribute('dir', 'rtl');
			
			dragBar.style.left = "auto";
			dragBar.style.right = "301px";
		}
	}
}

Formulae.refreshHandlers = function() {
	let handler;
	for (let i = 0, n = Formulae.handlers.length; i < n; ++i) {
		handler = Formulae.handlers[i];
		
		handler.restart();
		handler.prepareDisplay();
		handler.display();
	}
	
	Formulae.setSelected(Formulae.sHandler, Formulae.sExpression, false);
};

Formulae.refreshTypesettingHandlers = function() {
	Formulae.clearHighlightedExpression();
	
	let expression;
	
	for (let i = 0, n = Formulae.handlers.length; i < n; ++i) {
		expression = Formulae.handlers[i].expression;
		if (expression.getTag().startsWith("Typesetting")) {
			Formulae.handlers[i].prepareDisplay();
			Formulae.handlers[i].display();
			
			if (Formulae.sHandler == Formulae.handlers[i]) { // restore selected expression
				if (!Formulae.readMode) {
					Formulae.setSelected(Formulae.sHandler, Formulae.sExpression, false);
				}
			}
		}
	}
};

Formulae.UnknownExpression = class extends Expression {
	//constructor() { // tag is set by createExpression
	//	super();
	//	this.description = "Unknown expression";
	//}
	
	getTag() { return this.tag; }
	getName() { return Formulae.messages.nameUnknownExpression; }
	getMnemonic() { return this.tag; }
	//canHaveChildren(count) { return count == this.children.length; }
	canHaveChildren(count) { return true; }
	
	prepareDisplay(context) {
		let offsetX = 10;
		let offsetY = 10 + context.fontInfo.size + 20;
		
		this.prepareDisplayAsFunction(context);
		
		this.oldWidth = this.width;
		
		this.width += offsetX + 10;
		
		let w = offsetX + Math.round(context.measureText(Formulae.messages.labelUnknownExpression).width) + 10;
		if (w > this.width) this.width = w;
		this.vertBaseline += offsetX;
		
		this.height += offsetY + 10;
		this.horzBaseline += offsetY;
		
		for (let i = 0, n = this.children.length; i < n; ++i) {
			this.children[i].x += offsetX;
			this.children[i].y += offsetY;
		}
	}
	
	display(context, x, y) {
		let offsetX = 10;
		let offsetY = 10 + context.fontInfo.size + 20;
		
		let bkp = this.width;
		
		this.width = this.oldWidth;
		this.height -= offsetY + 10;
		this.horzBaseline -= offsetY;
		this.vertBaseline -= offsetX;
		
		for (let i = 0, n = this.children.length; i < n; ++i) {
			this.children[i].x -= offsetX;
			this.children[i].y -= offsetY;
		}
		
		this.displayAsFunction(context, x + offsetX, y + offsetY);
		
		this.width = bkp;
		this.height += offsetY + 10;
		this.horzBaseline += offsetY;
		this.vertBaseline += offsetX;
		
		for (let i = 0, n = this.children.length; i < n; ++i) {
			this.children[i].x += offsetX;
			this.children[i].y += offsetY;
		}
		
		//////////////////////////////////
		
		let bkpFillStyle = context.fillStyle;
		let bkpStrokeStyle = context.strokeStyle;
		
		context.fillStyle = "red";
		context.strokeStyle = "red";
		
		context.strokeRect(x, y, this.width, this.height);
		context.beginPath();
		context.moveTo (x, y + 10 + context.fontInfo.size + 10);              // preventing obfuscation
		context.lineTo (x + this.width, y + 10 + context.fontInfo.size + 10); // preventing obfuscation
		context.stroke();
		
		super.drawText(context, Formulae.messages.labelUnknownExpression, x + 10, y + 10 + context.fontInfo.size);
		
		context.fillStyle = bkpFillStyle;
		context.strokeStyle = bkpStrokeStyle;
	}
};

Formulae.IllegalArgumentsExpression = class extends Expression {
	constructor(tag) {
		super();
		this.tag = tag;
		
		this.names = [];
		this.values = [];
	}
	
	getTag() { return this.tag; }
	getName() { return Formulae.messages.nameInvalidNumberExpressions; }
	getMnemonic() { return this.tag; }
	canHaveChildren(count) { return count == this.children.length; }
	
	set(name, value) {
		this.names.push(name);
		this.values.push(value);
	}
	
	get(name)                                  { throw new Error("Invalid attribute [" + name + "]"); }
	setSerializationStrings(strings, promises) { throw new Error("Expression has no attributes"); }
	getSerializationNames()                    { return this.names; }
	async getSerializationStrings()            { return this.values; }
	
	prepareDisplay(context) {
		let offsetX = 10;
		let offsetY = 10 + context.fontInfo.size + 20;
		
		this.prepareDisplayAsFunction(context);
		
		this.oldWidth = this.width;
		
		this.width += offsetX + 10;
		
		let w = offsetX + Math.round(context.measureText(Formulae.messages.labelInvalidNumberExpressions).width) + 10;
		if (w > this.width) this.width = w;
		this.vertBaseline += offsetX;
		
		this.height += offsetY + 10;
		this.horzBaseline += offsetY;
		
		for (let i = 0, n = this.children.length; i < n; ++i) {
			this.children[i].x += offsetX;
			this.children[i].y += offsetY;
		}
	}
	
	display(context, x, y) {
		let offsetX = 10;
		let offsetY = 10 + context.fontInfo.size + 20;
		
		let bkp = this.width;
		
		this.width = this.oldWidth;
		this.height -= offsetY + 10;
		this.horzBaseline -= offsetY;
		this.vertBaseline -= offsetX;
		
		for (let i = 0, n = this.children.length; i < n; ++i) {
			this.children[i].x -= offsetX;
			this.children[i].y -= offsetY;
		}
		
		this.displayAsFunction(context, x + offsetX, y + offsetY);
		
		this.width = bkp;
		this.height += offsetY + 10;
		this.horzBaseline += offsetY;
		this.vertBaseline += offsetX;
		
		for (let i = 0, n = this.children.length; i < n; ++i) {
			this.children[i].x += offsetX;
			this.children[i].y += offsetY;
		}
		
		//////////////////////////////////
		
		let bkpFillStyle = context.fillStyle;
		let bkpStrokeStyle = context.strokeStyle;
		
		context.fillStyle = "red";
		context.strokeStyle = "red";
		
		context.strokeRect(x, y, this.width, this.height);
		context.beginPath();
		context.moveTo (x, y + 10 + context.fontInfo.size + 10);              // preventing obfuscation
		context.lineTo (x + this.width, y + 10 + context.fontInfo.size + 10); // preventing obfuscation
		context.stroke();
		
		super.drawText(context, Formulae.messages.labelInvalidNumberExpressions, x + 10, y + 10 + context.fontInfo.size);
		
		context.fillStyle = bkpFillStyle;
		context.strokeStyle = bkpStrokeStyle;
	}
};

Formulae.WaitingCancelExpression = class extends Expression.LabelExpression {
	/*
	constructor(handler) {
		this.handler = handler;
		super();
	}
	*/
	
	getTag() { return "Formulae.WaitingCancelExpression"; }
	getName() { return "Cancel button"; }
	getLabel() { return "Waiting. Action to cancel"; }
}

const actionWaitingCancel = {
	isAvailableNow: () => true,
	getDescription: () => "Cancel",
	doAction: () => {
		let controller = Formulae.sExpression.controller; // converse
		if (controller) {
			controller.abort();
		}
		
		let session = Formulae.sExpression.session; // compute
		if (session) {
			session.isCanceled = true;
			//return;
		}
		
		const canceled = Formulae.createExpression("String.Text");
		canceled.set("Value", "Canceled");
		
		Formulae.sExpression.replaceBy(canceled);
		Formulae.sHandler.prepareDisplay();
		Formulae.sHandler.display();
		Formulae.setSelected(Formulae.sHandler, canceled, false);
	}
};

Formulae.addAction("Formulae.WaitingCancelExpression", actionWaitingCancel);

Formulae.WaitingExpressionClass = class extends Expression.LabelExpression {
	getTag()   { return "Formulae.WaitingExpression"; }
	getLabel() { return Formulae.messages.labelWaiting; }
	getName()  { return Formulae.messages.nameWaiting; }
};

Formulae.LocalConnectionErrorClass = class extends Expression.LabelExpression {
	getTag()   { return "Formulae.LocalConnectionError"; }
	getLabel() { return Formulae.messages.labelLocalConnectionError; }
	getName()  { return Formulae.messages.nameLocalConnectionError; }
	getColor() { return "orangered"; }
};

Formulae.RemoteConnectionErrorClass = class extends Expression.LabelExpression {
	getTag()   { return "Formulae.RemoteConnectionError"; }
	getLabel() { return Formulae.messages.labelRemoteConnectionError; }
	getName()  { return Formulae.messages.nameRemoteConnectionError; }
	getColor() { return "orangered"; }
};

Formulae.QuotaExceededClass = class extends Expression.LabelExpression {
	getTag()   { return "Formulae.QuotaExceeded"; }
	getLabel() { return Formulae.messages.nameQuotaExceededError; }
	getName()  { return Formulae.messages.labelQuotaExceededError; }
	getColor() { return "orangered"; }
};

Formulae.getLocaleName = function(locale) {
	//console.log(locale);
	let arr = Formulae.locales[locale];
	let hasCountry = arr[1] != null;
	
	let name = Formulae.messages["language_" + arr[0]];
	if (hasCountry || arr[6]) {
		name += " (\u200e";
		
		if (hasCountry) {
			name += Formulae.messages["country_" + arr[1]];
		}
		
		if (arr[6]) {
			if (hasCountry) name += ", ";
			
			name += Formulae.messages["variant_" + locale];
		}
		
		name += ")\u200e";
	}
	
	return name;
}

Formulae.appendTimeOffset = function(offset) {
	let s;
	
	if (offset >= 0) {
		s = "+";
	}
	else {
		s = "-";
		offset = -offset;
	}
	
	offset = Math.floor(offset / 60000);
	
	let h = Math.floor(offset / 60);
	if (h < 10) s += "0";
	
	s += h + ":";
	
	let m = offset % 60;
	if (m < 10) s += "0";
	
	s += m;
	return s;
};

Formulae.getTimeZoneName = function(tz) {
	let s = "(UTC ";
	let offset1 = Formulae.timeZones[tz][0];
	let offset2 = Formulae.timeZones[tz][1];
	
	s += Formulae.appendTimeOffset(offset1);
	if (offset2 != 0) {
		s += " " + Formulae.appendTimeOffset(offset1 + offset2);
	}
	
	s += ") " + tz;
	
	return s;
};

Formulae.setModal = element => {
	while (Formulae.modalContent.firstChild) {
		Formulae.modalContent.removeChild(Formulae.modalContent.firstChild);
	}
	Formulae.modalContent.appendChild(element);
	Formulae.modal.style.display = "block";
	Formulae.modal.focus();
};

Formulae.resetModal = () => Formulae.modal.style.display = "none";

Formulae.Package = class {};
Formulae.Package.setExpressions = (module) => {};
Formulae.Package.setEditions = () => {};
Formulae.Package.setActions = () => {};
Formulae.Package.setReducers = () => {};
Formulae.Package.isConfigurable = () => false;
Formulae.Package.onConfiguration = () => {};

Formulae.ExpressionPackage = class {};
Formulae.ExpressionPackage.isConfigurable = () => false;
Formulae.ExpressionPackage.onConfiguration = () => {};
Formulae.ExpressionPackage.setExpressions = (module) => {};

Formulae.EditionPackage = class {};
Formulae.EditionPackage.setEditions = () => {};
Formulae.EditionPackage.setActions = () => {};

Formulae.ReductionPackage = class {};
Formulae.ReductionPackage.setReducers = () => {};

