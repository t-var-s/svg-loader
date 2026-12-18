const stage = document.getElementById('stage');
const SVGLoader = customElements.get('svg-loader');
const tests = [];
let unique = 0;

function test(name, run){ tests.push({ name, run }); }

function assert(condition, message){
    if (!condition){ throw new Error(message); }
}

function fresh(path){ return `${path}${path.includes('?') ? '&' : '?'}t=${++unique}`; }

function make(src, html = ''){
    const element = document.createElement('svg-loader');
    if (src){ element.setAttribute('src', src); }
    element.innerHTML = html;
    return element;
}

function next(element, type, ms = 3000){
    return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`no ${type} event within ${ms}ms`)), ms);
        element.addEventListener(type, event => { clearTimeout(timer); resolve(event); }, { once: true });
    });
}

function wait(ms = 300){ return new Promise(resolve => setTimeout(resolve, ms)); }

function requestsFor(src){
    const href = new URL(src, document.baseURI).href;
    return window.requests.filter(request => request === href).length;
}

function names(element){ return [...element.childNodes].map(node => node.nodeName.toLowerCase()); }

function inState(element, state){
    try { return element.matches(`:state(${state})`); } catch { return true; }
}

test('loads an svg into the light DOM as a decorative image', async () => {
    const element = make(fresh('fixtures/icon.svg'));
    stage.append(element);
    await next(element, 'load');
    const svg = element.firstElementChild;
    assert(names(element).join() === 'svg', `children are ${names(element)}`);
    assert(svg.getAttribute('data-name') === 'icon', 'wrong svg');
    assert(svg.getAttribute('aria-hidden') === 'true', 'svg is not aria-hidden');
    assert(inState(element, 'loaded'), 'not in loaded state');
});

test('label makes the icon an accessible image and updates live', async () => {
    const element = make(fresh('fixtures/icon.svg'));
    element.setAttribute('label', 'Settings');
    stage.append(element);
    await next(element, 'load');
    const svg = element.firstElementChild;
    assert(svg.getAttribute('role') === 'img' && svg.getAttribute('aria-label') === 'Settings', 'label not applied');
    assert(!svg.hasAttribute('aria-hidden'), 'labelled svg is aria-hidden');
    element.label = 'Preferences';
    assert(svg.getAttribute('aria-label') === 'Preferences', 'label did not update');
    element.removeAttribute('label');
    assert(svg.getAttribute('aria-hidden') === 'true' && !svg.hasAttribute('role'), 'removing label did not make it decorative');
});

test('replaces fallback content once loaded', async () => {
    const element = make(fresh('fixtures/icon.svg'), '<span>fallback</span>');
    stage.append(element);
    assert(names(element).join() === 'span', 'fallback missing while loading');
    await next(element, 'load');
    assert(names(element).join() === 'svg', `children are ${names(element)}`);
});

test('loads when only whitespace is inside', async () => {
    const src = fresh('fixtures/icon.svg');
    stage.innerHTML = `<svg-loader src="${src}"> </svg-loader>`;
    const element = stage.firstElementChild;
    await next(element, 'load');
    assert(names(element).join() === 'svg', `children are ${names(element)}`);
});

test('parsed elements end with only the svg, fallback included', async () => {
    await wait();
    for (const id of ['parsed-plain', 'parsed-fallback']){
        const element = document.getElementById(id);
        assert(names(element).join() === 'svg', `#${id} children are ${names(element)}`);
    }
});

test('keeps fallback content and reports an error when loading fails', async () => {
    const element = make(fresh('fixtures/missing.svg'), '<span>fallback</span>');
    stage.append(element);
    const event = await next(element, 'error');
    assert(event.error instanceof Error && /404/.test(event.message), `unexpected error: ${event.message}`);
    assert(names(element).join() === 'span', `children are ${names(element)}`);
    assert(inState(element, 'error'), 'not in error state');
});

test('moving the element while it loads inserts a single svg', async () => {
    const src = fresh('fixtures/icon.svg');
    const element = make(src);
    stage.append(element);
    element.remove();
    stage.append(element);
    await next(element, 'load');
    await wait();
    assert(element.querySelectorAll('svg').length === 1, `${element.querySelectorAll('svg').length} svgs`);
    assert(requestsFor(src) === 1, `${requestsFor(src)} requests`);
});

test('moving a loaded element keeps its svg without reloading', async () => {
    const element = make(fresh('fixtures/icon.svg'));
    stage.append(element);
    await next(element, 'load');
    const svg = element.firstElementChild;
    let loads = 0;
    element.addEventListener('load', () => loads++);
    element.remove();
    stage.prepend(element);
    await wait();
    assert(element.firstElementChild === svg && loads === 0, 'reloaded after moving');
});

test('setting src after the element is connected loads it', async () => {
    const element = make(null);
    stage.append(element);
    element.src = fresh('fixtures/icon.svg');
    await next(element, 'load');
    assert(element.querySelector('svg'), 'no svg');
    assert(element.src === element.getAttribute('src'), 'src property does not reflect the attribute');
});

test('changing src replaces the icon', async () => {
    const element = make(fresh('fixtures/icon.svg'));
    stage.append(element);
    await next(element, 'load');
    element.setAttribute('src', fresh('fixtures/other.svg'));
    await next(element, 'load');
    assert(names(element).join() === 'svg', `children are ${names(element)}`);
    assert(element.firstElementChild.getAttribute('data-name') === 'other', 'old icon still shown');
});

test('rapid src changes keep only the latest icon', async () => {
    const element = make(fresh('fixtures/icon.svg'));
    stage.append(element);
    element.setAttribute('src', fresh('fixtures/other.svg'));
    await next(element, 'load');
    await wait();
    assert(names(element).join() === 'svg', `children are ${names(element)}`);
    assert(element.firstElementChild.getAttribute('data-name') === 'other', 'stale icon won');
});

test('removing src removes the icon', async () => {
    const element = make(fresh('fixtures/icon.svg'));
    stage.append(element);
    await next(element, 'load');
    element.removeAttribute('src');
    assert(element.childNodes.length === 0, `children are ${names(element)}`);
});

test('instances share one request per URL but own their svg', async () => {
    const src = fresh('fixtures/icon.svg');
    const elements = [make(src), make(src), make(src)];
    stage.append(...elements);
    await Promise.all(elements.map(element => next(element, 'load')));
    assert(requestsFor(src) === 1, `${requestsFor(src)} requests`);
    assert(new Set(elements.map(element => element.firstElementChild)).size === 3, 'svg nodes are shared');
});

test('failed requests are retried by later loads', async () => {
    const src = fresh('fixtures/missing.svg');
    const first = make(src);
    stage.append(first);
    await next(first, 'error');
    const second = make(src);
    stage.append(second);
    await next(second, 'error');
    assert(requestsFor(src) === 2, `${requestsFor(src)} requests`);
});

test('rejects a response that is an HTML page', async () => {
    const element = make(fresh('fixtures/page.html'));
    stage.append(element);
    const event = await next(element, 'error');
    assert(/not a single SVG/.test(event.message), event.message);
    assert(element.childNodes.length === 0, `children are ${names(element)}`);
});

test('rejects markup that breaks out of the svg', async () => {
    const element = make(fresh('fixtures/breakout.svg'));
    stage.append(element);
    await next(element, 'error');
    await wait();
    assert(element.childNodes.length === 0, `children are ${names(element)}`);
    assert(window.pwned === undefined, 'script ran');
});

test('strips scripts, event handlers and script URLs', async () => {
    const element = make(fresh('fixtures/active.svg'));
    stage.append(element);
    await next(element, 'load');
    await wait(500);
    const svg = element.firstElementChild;
    assert(window.pwned === undefined, 'script ran');
    assert(!svg.querySelector('script, foreignObject, set, [attributeName="onclick"]'), 'active elements remain');
    const handlers = [svg, ...svg.querySelectorAll('*')].flatMap(node => [...node.attributes]).filter(attribute => /^on/i.test(attribute.name));
    assert(handlers.length === 0, `handlers remain: ${handlers.map(attribute => attribute.name)}`);
    const links = [...svg.querySelectorAll('a')];
    assert(links.length === 3 && links[2].getAttribute('href') === '#safe', 'safe link changed');
    assert(!links[0].hasAttribute('href') && !links[1].hasAttribute('xlink:href'), 'script URL kept');
    assert(svg.querySelector('[attributeName="opacity"]'), 'harmless animation removed');
});

test('tolerates malformed svg the way inline svg does', async () => {
    const element = make(fresh('fixtures/malformed.svg'));
    stage.append(element);
    await next(element, 'load');
    assert(element.firstElementChild.getAttribute('data-name') === 'malformed', 'wrong svg');
});

test('accept hook can refuse a source without fetching it', async () => {
    const src = fresh('fixtures/icon.svg?blocked');
    SVGLoader.accept = href => !href.includes('blocked');
    try{
        const element = make(src);
        stage.append(element);
        const event = await next(element, 'error');
        assert(/not accepted/.test(event.message), event.message);
        assert(requestsFor(src) === 0, 'refused source was fetched');
    } finally {
        SVGLoader.accept = null;
    }
});

test('including the script twice is harmless', async () => {
    let failure = null;
    const onError = event => { failure = event.error || event.message; };
    window.addEventListener('error', onError);
    const script = document.createElement('script');
    script.src = '../svg-loader.js?again';
    const loaded = next(script, 'load');
    document.head.append(script);
    await loaded;
    window.removeEventListener('error', onError);
    assert(!failure, `error: ${failure}`);
    assert(customElements.get('svg-loader') === SVGLoader, 'definition changed');
});

window.testResults = (async () => {
    const list = document.getElementById('results');
    const results = [];
    for (const { name, run } of tests){
        let error = null;
        try { await run(); } catch (caught){ error = caught; }
        stage.replaceChildren();
        results.push({ name, ok: !error, error: error?.message });
        const item = document.createElement('li');
        item.className = error ? 'fail' : 'pass';
        item.textContent = error ? `${name}: ${error.message}` : name;
        list.append(item);
    }
    const failed = results.filter(result => !result.ok).length;
    document.getElementById('summary').textContent = `${results.length - failed} passed, ${failed} failed`;
    return { passed: results.length - failed, failed, failures: results.filter(result => !result.ok) };
})();
