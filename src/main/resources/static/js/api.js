(function () {
    const LANGUAGE_MAP = {
        Java: "java",
        Python: "python",
        JavaScript: "javascript",
        TypeScript: "typescript",
        SQL: "sql",
        XML: "xml",
        JSON: "json",
        YAML: "yaml",
        Bash: "bash",
        HTML: "xml",
        CSS: "css",
        "Plain Text": "plaintext"
    };

    async function request(path, options) {
        const settings = options || {};
        const headers = new Headers(settings.headers || {});
        if (settings.body !== undefined && !headers.has("Content-Type")) {
            headers.set("Content-Type", "application/json");
        }
        if (settings.admin) {
            const key = sessionStorage.getItem("interview.adminKey") || "";
            if (key) {
                headers.set("X-Admin-Key", key);
            }
        }
        let response;
        try {
            response = await fetch(path, {
                method: settings.method || "GET",
                headers: headers,
                body: settings.body === undefined ? undefined : JSON.stringify(settings.body)
            });
        } catch (error) {
            const failure = new Error("The server could not be reached.");
            failure.cause = error;
            throw failure;
        }
        if (response.status === 204) {
            return null;
        }
        const text = await response.text();
        let payload = null;
        if (text) {
            try {
                payload = JSON.parse(text);
            } catch (error) {
                const failure = new Error("The server returned a response that was not JSON.");
                failure.status = response.status;
                throw failure;
            }
        }
        if (!response.ok) {
            const failure = new Error((payload && payload.message) || response.statusText || "Request failed.");
            failure.status = response.status;
            failure.fields = payload && payload.fields ? payload.fields : null;
            throw failure;
        }
        return payload;
    }

    function toast(message, kind) {
        let element = document.getElementById("toast");
        if (!element) {
            element = document.createElement("div");
            element.id = "toast";
            element.className = "toast";
            element.setAttribute("role", "status");
            document.body.appendChild(element);
        }
        element.textContent = message;
        element.dataset.kind = kind || "ok";
        element.classList.add("show");
        window.clearTimeout(element.hideTimer);
        element.hideTimer = window.setTimeout(function () {
            element.classList.remove("show");
        }, 3200);
    }

    function formatDate(value) {
        if (!value) {
            return "Unknown";
        }
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            return "Unknown";
        }
        return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
    }

    function isRecent(value) {
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) {
            return false;
        }
        return Date.now() - date.getTime() <= 14 * 24 * 60 * 60 * 1000;
    }

    function excerpt(value) {
        const text = (value || "").replace(/\s+/g, " ").trim();
        if (text.length <= 160) {
            return text;
        }
        return text.slice(0, 157).replace(/\s+\S*$/, "") + "…";
    }

    function difficultyClass(value) {
        if (value === "Beginner") return "beginner";
        if (value === "Intermediate") return "intermediate";
        if (value === "Advanced") return "advanced";
        if (value === "Principal Architect") return "principal";
        return "";
    }

    const CODE_WORD_EXCEPTIONS = new Set(["GitHub", "JavaScript", "TypeScript", "LinkedIn", "PowerPoint", "YouTube", "OpenAI"]);
    const INLINE_PATTERN = new RegExp([
        "`([^`]+)`",                                                    // 1 explicit code
        "\\*\\*([^*]+)\\*\\*",                                          // 2 explicit bold
        "(https?://[^\\s,)]+[^\\s,.)])",                                // 3 URL
        "(@[A-Z][A-Za-z]+(?:\\([^)]*\\))?)",                            // 4 annotation
        "(\\b[a-z][a-z0-9]*(?:\\.[a-z0-9][a-z0-9-]*){2,}(?:=[^\\s,]+)?|\\bspring-(?:ai|boot)-[a-z0-9-]+)", // 5 property key or artifact
        "(\\b[A-Za-z][A-Za-z0-9]*(?:\\.[A-Za-z_][A-Za-z0-9_]*)*\\(\\))", // 6 method call
        "(\\b[A-Z]{2,}(?:_[A-Z0-9]+)+\\b)",                             // 7 constant
        "(\\b[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]+)+(?:\\.[A-Z_][A-Za-z0-9_]*)?\\b)", // 8 class name
        "(\\b[a-z]+[A-Z][A-Za-z0-9]*\\b)"                               // 9 lowerCamel name
    ].join("|"), "g");

    function appendInline(parent, text) {
        let last = 0;
        String(text).replace(INLINE_PATTERN, function (match) {
            const groups = Array.prototype.slice.call(arguments, 1, 10);
            const offset = arguments[10];
            if (offset > last) {
                parent.appendChild(document.createTextNode(text.slice(last, offset)));
            }
            last = offset + match.length;
            if (groups[1] !== undefined) {
                const strong = document.createElement("strong");
                strong.textContent = groups[1];
                parent.appendChild(strong);
            } else if (groups[7] !== undefined && CODE_WORD_EXCEPTIONS.has(match)) {
                parent.appendChild(document.createTextNode(match));
            } else {
                const code = document.createElement("code");
                code.className = "inline-code";
                code.textContent = groups[0] !== undefined ? groups[0] : match;
                parent.appendChild(code);
            }
            return match;
        });
        if (last < text.length) {
            parent.appendChild(document.createTextNode(text.slice(last)));
        }
    }

    function splitLead(block) {
        const match = /^(.{12,180}?[.?!:])\s+(?=\S)/.exec(block);
        if (!match || /\b(e\.g|i\.e|etc)\.$/i.test(match[1])) {
            return null;
        }
        return [match[1], block.slice(match[0].length)];
    }

    function appendBlock(parent, block, leadBold) {
        const lines = block.split("\n");
        if (lines.every(function (line) { return /^\s*([-*]|\d+[.)])\s+/.test(line); })) {
            const ordered = /^\s*\d/.test(lines[0]);
            const list = document.createElement(ordered ? "ol" : "ul");
            list.className = "prose-list";
            lines.forEach(function (line) {
                const item = document.createElement("li");
                appendInline(item, line.replace(/^\s*([-*]|\d+[.)])\s+/, ""));
                list.appendChild(item);
            });
            parent.appendChild(list);
            return;
        }
        if (/^#{1,4}\s+/.test(block)) {
            const heading = document.createElement("h3");
            appendInline(heading, block.replace(/^#{1,4}\s+/, ""));
            parent.appendChild(heading);
            return;
        }
        const paragraph = document.createElement("p");
        const parts = leadBold ? splitLead(block) : null;
        if (parts) {
            const lead = document.createElement("span");
            lead.className = "lead-in";
            appendInline(lead, parts[0]);
            paragraph.appendChild(lead);
            paragraph.appendChild(document.createTextNode(" "));
            appendInline(paragraph, parts[1]);
        } else {
            appendInline(paragraph, block);
        }
        parent.appendChild(paragraph);
    }

    // Renders plain text as formatted prose: paragraphs, lists, `code`, **bold**, and
    // Spring AI names (classes, methods, properties) shown as inline code.
    // options.points: number each paragraph; options.leadBold: emphasise the first sentence.
    function fillProse(container, text, options) {
        const settings = options || {};
        container.replaceChildren();
        const blocks = String(text || "").split(/\n\s*\n/).map(function (block) {
            return block.trim();
        }).filter(Boolean);
        if (!blocks.length) {
            const paragraph = document.createElement("p");
            paragraph.className = "muted";
            paragraph.textContent = "Nothing written yet.";
            container.appendChild(paragraph);
            return;
        }
        if (!settings.points) {
            blocks.forEach(function (block) { appendBlock(container, block, settings.leadBold); });
            return;
        }
        const list = document.createElement("ol");
        list.className = "solution-points";
        blocks.forEach(function (block) {
            const item = document.createElement("li");
            appendBlock(item, block, settings.leadBold);
            list.appendChild(item);
        });
        container.appendChild(list);
    }

    function renderCode(pre, source, languageLabel) {
        pre.replaceChildren();
        const code = document.createElement("code");
        const language = LANGUAGE_MAP[languageLabel] || "plaintext";
        if (!source) {
            code.className = "is-empty";
            code.textContent = "No code example.";
            pre.appendChild(code);
            return;
        }
        if (window.hljs && window.hljs.getLanguage && window.hljs.getLanguage(language)) {
            code.className = "hljs language-" + language;
            code.innerHTML = window.hljs.highlight(source, { language: language, ignoreIllegals: true }).value;
        } else {
            code.textContent = source;
        }
        pre.appendChild(code);
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
        } catch (error) {
            const area = document.createElement("textarea");
            area.value = text;
            area.setAttribute("readonly", "");
            document.body.appendChild(area);
            area.select();
            document.execCommand("copy");
            area.remove();
        }
    }

    window.Interview = {
        request: request,
        toast: toast,
        formatDate: formatDate,
        isRecent: isRecent,
        excerpt: excerpt,
        difficultyClass: difficultyClass,
        fillProse: fillProse,
        renderCode: renderCode,
        copyText: copyText
    };
})();
