import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const component = await readFile(
  new URL("../src/components/admin/product-admin.jsx", import.meta.url),
  "utf8",
);
const styles = await readFile(
  new URL("../src/styles/product-admin.css", import.meta.url),
  "utf8",
);

test("product admin layout exposes a draggable form resizer", () => {
  assert.match(component, /useRef:\s*adminUseRef/);
  assert.match(component, /adminLayoutRef/);
  assert.match(component, /adminFormWidth/);
  assert.match(component, /startLayoutResize/);
  assert.match(component, /className="admin-layout-resizer"/);
  assert.match(component, /onPointerDown=\{startLayoutResize\}/);
  assert.match(component, /--admin-form-width/);
});

test("product admin grid uses the resizable form width on desktop only", () => {
  assert.match(styles, /--admin-form-width:\s*minmax\(360px,\s*430px\)/);
  assert.match(styles, /grid-template-columns:\s*var\(--admin-form-width\)\s+8px\s+minmax\(0,\s*1fr\)/);
  assert.match(styles, /\.admin-layout-resizer/);
  assert.match(styles, /cursor:\s*col-resize/);
  assert.match(styles, /@media\s*\(max-width:\s*1050px\)[\s\S]*grid-template-columns:\s*1fr/);
  assert.match(styles, /@media\s*\(max-width:\s*1050px\)[\s\S]*\.admin-layout-resizer[\s\S]*display:\s*none/);
});
