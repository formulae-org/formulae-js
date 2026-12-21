![Fōrmulæ banner](banner.png)

# Fōrmulæ — web application (`formulae-js`)

Fōrmulæ is a web-based visual environment for **composing**, **conversing**, and **computing** with tree-structured expressions. You build expressions by navigating and editing a tree — never by typing syntax — and they are rendered as mathematical and scientific notation on an HTML canvas. It runs entirely in the browser; there is nothing to install.

🌐 **Live at [formulae.org](https://formulae.org)** · 📦 **Organization: [formulae-org](https://github.com/formulae-org)**

This repository is the **main program** — the part that is always present, whatever fields you work in:

- The **engine** that visualizes, edits and manipulates expressions.
- The **editing interface**, a [read–eval–print loop](https://en.wikipedia.org/wiki/Read%E2%80%93eval%E2%80%93print_loop): each input expression is followed by its result. Unlike a typical REPL, you can select an earlier input, modify it, and request the result again. Scripts can be saved as local files to be retrieved later or shared.
- The **reduction engine** that evaluates expressions and returns results to be displayed.
- **AI connections** for the Converse mode (OpenAI, Anthropic, Google, and local models via Ollama).
- Message files (JSON) for several human languages, plus the HTML, CSS, images and icons the web app needs.

## The three modes

- **Compose** — present expressions: paragraphs, tables, equations, images, links, colors and lists. Because composing and computing share the same expressions, one file is both a runnable program and a formatted, human-readable document.
- **Converse** — send an expression to an AI model as a prompt. The model replies with a Fōrmulæ expression that renders in place, so equations, tables, code and inline images can appear in both the prompt and the response. Seet the [AI Converse demo](https://formulae.org/?script=examples/AI%20converse).
- **Compute** — evaluate expressions: arithmetic, symbolic algebra, logic, lists, strings, control flow, and more.

## Packages

The main program handles expressions only in the abstract; the expressions for a specific field — arithmetic, typesetting, programming, … — live in separate **packages**, each in its own repository (`package-{name}-js`, listed under [formulae-org](https://github.com/formulae-org)). The program loads a base set of packages at startup and can load others on demand. Because the [programming package](https://github.com/formulae-org/package-programming-js) makes Fōrmulæ [Turing-complete](https://formulae.org/?script=examples/Universal_Turing_machine) and its expressions are pretty-printed, Fōrmulæ is also a **visual programming language**. To build your own package, see the [**Developer's guide for packages**](https://formulae.org/?script=collaboration/guides/package_developer/index).

## Content

The entire [formulae.org](https://formulae.org) website — articles, showcases, examples and reference — is authored as Fōrmulæ `.formulae` files, not HTML, in the separate [web-content](https://github.com/formulae-org/web-content) repository.

## Running it

The easiest way to use Fōrmulæ is at [formulae.org](https://formulae.org). The app is plain JavaScript ES modules with no build step — to run a copy locally, serve this directory with any static HTTP server.

## License

[GNU Affero General Public License v3.0](https://www.gnu.org/licenses/agpl-3.0.html).

## Examples

#### Response with a table:

![](https://github.com/formulae-org/.github/blob/main/images/ai.png)

#### Asking the AI ​​model to format its own response:

![](https://github.com/formulae-org/.github/blob/main/images/array_colors.png)

![](https://github.com/formulae-org/.github/blob/main/images/progressive_formatting.png)

#### Diagram with hyperlinks:

The following is just a non-interactive image, very compressed because of its size. Click to enlarge.

![](https://github.com/formulae-org/.github/blob/main/images/elementary_particles.png)

In the Fōrmulæ notebook hyperlinks are real, they open a new tab in your browser with the required web address.

#### Context

A prompt is sent together with the earlier prompts and answers above it, so it can refer to them:

![](https://github.com/formulae-org/.github/blob/main/images/context_text.png)

#### Keycaps:

![](https://github.com/formulae-org/.github/blob/main/images/cut_copy_paste.png)

#### Mathematics

A mathematical proof:

![](https://github.com/formulae-org/.github/blob/main/images/math_induction.png)

Creating a cheatsheet of formulas:

![](https://github.com/formulae-org/.github/blob/main/images/integrals.png)

#### Generation of drawings:

When the requested drawings are simple (consisting of a few, simple graphic primitives), the model chooses to build SVG, which is a image format based in text, so a model able to generate images is **not** required:

![](https://github.com/formulae-org/.github/blob/main/images/yin_yang.png)

Drawings can be anywhere:

![](https://github.com/formulae-org/.github/blob/main/images/polygons.png)

Moiré patterns:

![](https://github.com/formulae-org/.github/blob/main/images/moire.png)

Feynman diagram:

![](https://github.com/formulae-org/.github/blob/main/images/feynman.png)

Divisor lattice:

![](https://github.com/formulae-org/.github/blob/main/images/lattice.png)

Truchet tiles:

![](https://github.com/formulae-org/.github/blob/main/images/truchet.png)

Metro map:

![](https://github.com/formulae-org/.github/blob/main/images/metro_map.png)

Pentagram construction by compass and straightedge

![](https://github.com/formulae-org/.github/blob/main/images/pentagram.png)

Music sheet from a song:

![](https://github.com/formulae-org/.github/blob/main/images/music_sheet.png)

Celestial map:

![](https://github.com/formulae-org/.github/blob/main/images/celestial_map.png)

A typical calculus problem for the first year of university/college:

![](https://github.com/formulae-org/.github/blob/main/images/calculus_cone.png)

The context is not only text: here each prompt changes the drawing produced by the previous answer:

![](https://github.com/formulae-org/.github/blob/main/images/context_drawings.png)

#### Image recognition

The following prompt requires a model able to interpret images:

![](https://github.com/formulae-org/.github/blob/main/images/image_mario.png)

Prompt can mix images with other kind of expressions:

![](https://github.com/formulae-org/.github/blob/main/images/image_spot_differences.png)

#### Image generation:

The following prompt requires a model able to generate images:

![](https://github.com/formulae-org/.github/blob/main/images/image_generation.png)

#### Image edition:

Credit: Twohy, D. (Director). (2004). *The Chronicles of Riddick* [Film]. Universal Pictures.
![](https://github.com/formulae-org/.github/blob/main/images/image_edit.png)

#### Image composition:

![](https://github.com/formulae-org/.github/blob/main/images/image_composition.png)

#### Audio

Fōrmulæ supports audio expressions. They are shown as icons. In the notebook they are actionable in order to be played.

Audio expressions can be anywhere in both the prompt and the answer.

![](https://github.com/formulae-org/.github/blob/main/images/audio_table.png)
