/*! svg-loader 1.0.0 | https://github.com/t-var-s/svg-loader | AGPL-3.0 */
(() => {
    if (customElements.get('svg-loader')) { return; }

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const STATES = ['loading', 'loaded', 'error'];
    const supportsCustomStates = CSS.supports('selector(:state(loaded))');
    const sharedRequests = new Map();

    function fetchSVG(href){
        let request = sharedRequests.get(href);
        if (!request){
            request = (async () => {
                const response = await fetch(href);
                if (!response.ok){ throw new Error(`HTTP ${response.status} loading ${href}`); }
                return parseSVG(await response.text(), href);
            })();
            request.catch(() => { if (sharedRequests.get(href) === request){ sharedRequests.delete(href); } });
            sharedRequests.set(href, request);
        }
        return request;
    }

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
        stripActiveContent(svg);
        return svg;
    }

    function stripActiveContent(root){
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

    function parsingFinished(doc){
        if (doc.readyState !== 'loading'){ return Promise.resolve(); }
        return new Promise(resolve => doc.addEventListener('DOMContentLoaded', resolve, { once: true }));
    }

    class SVGLoader extends HTMLElement{
        static observedAttributes = ['src', 'label'];
        static accept = null;

        #internals = supportsCustomStates ? this.attachInternals() : null;
        #requestedSrc = null;
        #loadCount = 0;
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
            if (src === this.#requestedSrc){ return; }
            this.#requestedSrc = src;
            const load = ++this.#loadCount;
            if (!src){
                this.#clear();
                this.#setState(null);
                return;
            }
            this.#setState('loading');
            try{
                const href = new URL(src, this.ownerDocument.baseURI).href;
                if (SVGLoader.accept && !SVGLoader.accept(href)){ throw new Error(`${href} was not accepted`); }
                const source = await fetchSVG(href);
                await parsingFinished(this.ownerDocument);
                if (this.#isStale(load)){ return; }
                const svg = this.ownerDocument.importNode(source, true);
                this.#describe(svg);
                this.replaceChildren(svg);
                this.#svg = svg;
                this.#setState('loaded');
                this.#dispatchLater(new Event('load'));
            } catch (error){
                if (this.#isStale(load)){ return; }
                this.#requestedSrc = null;
                this.#clear();
                this.#setState('error');
                console.error('svg-loader:', error);
                this.#dispatchLater(new ErrorEvent('error', { error, message: error.message }));
            }
        }

        #isStale(load){ return load !== this.#loadCount; }

        #dispatchLater(event){ queueMicrotask(() => this.dispatchEvent(event)); }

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
            if (!this.#internals){ return; }
            for (const name of STATES){ this.#internals.states.delete(name); }
            if (state){ this.#internals.states.add(state); }
        }
    }

    customElements.define('svg-loader', SVGLoader);
})();
