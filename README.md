### svg-loader custom web component

An element that loads SVG code into the DOM so that it can be fully styled. 

Get your vector icons in at any color. 

![svg-loader](https://github.com/user-attachments/assets/05eb384f-780a-4377-ba35-41905e7fd1a6)

Use a src attribute to load that SVG file asynchronously. From the demo:
```html
<svg-loader src="img/settings.svg"></svg-loader>
```
You can just include something like:
```html
<script src="https://cdn.jsdelivr.net/gh/t-var-s/svg-loader@1.0.0/svg-loader.js"
        integrity="sha384-1f6uBqXSJpzuC8KedKyyn4NeZL27AqUW6etkZsakQLAomCU6dti6DQyVcONrd39/"
        crossorigin="anonymous"></script>
```
in the head of your page to use the svg-loader element. Pin a version like this so your pages don't change when the repository does, and the integrity hash makes the browser refuse the file if it was ever altered. The script also works as a module import, and including it twice is harmless.

#### Attributes, events and states

- src: the SVG file to load, resolved like an img src. Changing it loads the new file, and removing it removes the icon. It is also available as a property.
- label: makes the icon an accessible image with that name. Without it, the icon is hidden from screen readers, which suits icons next to text.
- Anything inside the element is fallback content, shown until the SVG loads and kept if it fails.
- A load event fires when the SVG is inserted, and an error event fires when it can't be, with the reason in event.error.
- The element exposes loading, loaded and error states for CSS.

```css
svg-loader:state(loading) { opacity: 0.5; }
svg-loader:state(error) { outline: 1px dashed red; }
```

Reserving the icon's space avoids a layout shift while it loads:
```css
svg-loader { display: inline-block; width: 1.5em; height: 1.5em; }
svg-loader svg { display: block; width: 100%; height: 100%; }
```

#### How it loads

Each URL is fetched once and shared by every element that uses it, while each element gets its own copy of the SVG to style. A failed request is retried the next time an element asks for that file. Moving an element around the page keeps its icon without loading it again.

The file is parsed as forgivingly as SVG written directly in a page, but it must contain a single svg root element, so an HTML error page served in its place is rejected.

#### Only load SVGs you trust

The SVG becomes part of your page, so its styles apply globally and its ids can clash with other copies of the same file. Scripts, event handler attributes, javascript: links and foreignObject content are removed before insertion, but that is a best effort, not a sanitizer. Load files you control, and note that files from another origin need CORS headers.

To restrict which files can load, set an accept function that receives each resolved URL:
```js
customElements.get('svg-loader').accept = (href) => href.startsWith(location.origin + '/icons/');
```

#### When to use it

For single-color icons, CSS can do the job without JavaScript by using the SVG as a mask-image over a background-color of currentColor. svg-loader is for when you want to style the SVG itself, such as separate paths, strokes, fills and animations.

#### Demo and tests

Browsers don't allow fetch from file:// pages, so serve the repository locally before opening the demo or the tests:
```sh
python3 -m http.server
```
Then open http://localhost:8000/demo/ or http://localhost:8000/test/. The test page runs in any browser and exposes its results as window.testResults.

*The demo uses four [Tabler Icons](https://github.com/tabler/tabler-icons) that are MIT licensed.*

*svg-loader is made available through an AGPL v3 license.* 
