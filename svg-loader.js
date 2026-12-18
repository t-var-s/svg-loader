/*
 * svg-loader: loads an SVG file into the light DOM so it can be fully styled with CSS.
 * https://github.com/t-var-s/svg-loader
 */
(() => {
    if (customElements.get('svg-loader')) { return; }

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const STATES = ['loading', 'loaded', 'error'];
    const sources = new Map();

    // One request per URL, shared by every instance. Failures are forgotten so a later load can retry.
    function fetchSVG(href){
        let request = sources.get(href);
        if (!request){
            request = (async () => {
                const response = await fetch(href);
                if (!response.ok){ throw new Error(`HTTP ${response.status} loading ${href}`); }
                return parseSVG(await response.text(), href);
            })();
            request.catch(() => { if (sources.get(href) === request){ sources.delete(href); } });
            sources.set(href, request);
        }
        return request;
    }

    // The HTML parser is forgiving, like SVG written inline in a page, and parses into an inert template.
    function parseSVG(markup, href){
        const template = document.createElement('template');
        template.innerHTML = markup;
        const nodes = [...template.content.childNodes].filter(node =>
            node.nodeType === Node.ELEMENT_NODE || (node.nodeType === Node.TEXT_NODE && node.data.trim())
        );
        const svg = nodes[0];
        if (nodes.length !== 1 || svg.namespaceURI !== SVG_NS || svg.localName !== 'svg'){
            throw new Error(`${href} is not a single SVG element`);
        }
        sanitize(svg);
        return svg;
    }

    // Best effort against active content. It is no substitute for loading only trusted files.
    function sanitize(root){
        for (const element of [root, ...root.querySelectorAll('*')]){
            const name = element.localName.toLowerCase();
            const animated = element.getAttribute('attributeName') || '';
            if (name === 'script' || name === 'foreignobject'){ element.remove(); continue; }
            if ((name === 'animate' || name === 'set') && /^(on|href$|xlink:href$)/i.test(animated)){ element.remove(); continue; }
            for (const { name: attribute, value } of [...element.attributes]){
                const isHandler = /^on/i.test(attribute);
                const isScriptURL = /^(javascript|vbscript):/i.test(value.replace(/[\u0000- ]/g, ''));
                if (isHandler || isScriptURL){ element.removeAttribute(attribute); }
            }
        }
    }

    function parsed(doc){
        if (doc.readyState !== 'loading'){ return Promise.resolve(); }
        return new Promise(resolve => doc.addEventListener('DOMContentLoaded', resolve, { once: true }));
    }

    class SVGLoader extends HTMLElement{
        static observedAttributes = ['src', 'label'];
        // Optional allowlist: customElements.get('svg-loader').accept = href => boolean
        static accept = null;

        #internals = this.attachInternals();
        #requested = null;
        #token = 0;
        #svg = null;

        get src(){ return this.getAttribute('src') ?? ''; }
        set src(value){ this.setAttribute('src', value); }
        get label(){ return this.getAttribute('label') ?? ''; }
        set label(value){ this.setAttribute('label', value); }

        connectedCallback(){ this.#load(); }

        attributeChangedCallback(name, previous, value){
            if (previous === value){ return; }
            if (name === 'label'){ if (this.#svg){ this.#describe(this.#svg); } return; }
            if (this.isConnected){ this.#load(); }
        }

        async #load(){
            const src = this.getAttribute('src');
            if (src === this.#requested){ return; }
            this.#requested = src;
            const token = ++this.#token;
            if (!src){
                this.#clear();
                this.#setState(null);
                return;
            }
            this.#setState('loading');
            try{
                await null; // events always fire after the current task, like img
                const href = new URL(src, this.ownerDocument.baseURI).href;
                if (SVGLoader.accept && !SVGLoader.accept(href)){ throw new Error(`${href} was not accepted`); }
                const source = await fetchSVG(href);
                // Wait for the parser so fallback children it is still adding get replaced too.
                await parsed(this.ownerDocument);
                if (token !== this.#token){ return; }
                const svg = this.ownerDocument.importNode(source, true);
                this.#describe(svg);
                this.replaceChildren(svg);
                this.#svg = svg;
                this.#setState('loaded');
                this.dispatchEvent(new Event('load'));
            } catch (error){
                if (token !== this.#token){ return; }
                this.#requested = null;
                this.#clear();
                this.#setState('error');
                console.error('svg-loader:', error);
                this.dispatchEvent(new ErrorEvent('error', { error, message: error.message }));
            }
        }

        #clear(){
            this.#svg?.remove();
            this.#svg = null;
        }

        #describe(svg){
            const label = this.getAttribute('label');
            if (label){
                svg.setAttribute('role', 'img');
                svg.setAttribute('aria-label', label);
                svg.removeAttribute('aria-hidden');
            } else {
                svg.setAttribute('aria-hidden', 'true');
                svg.removeAttribute('role');
                svg.removeAttribute('aria-label');
            }
        }

        #setState(state){
            try{
                for (const name of STATES){ this.#internals.states.delete(name); }
                if (state){ this.#internals.states.add(state); }
            } catch { /* custom states are unsupported in this browser */ }
        }
    }

    customElements.define('svg-loader', SVGLoader);
})();
