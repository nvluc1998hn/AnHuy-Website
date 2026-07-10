import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const component = await readFile(
  new URL("../src/components/pages/product-detail.jsx", import.meta.url),
  "utf8",
);

test("product detail tabs do not include the review section", () => {
  assert.doesNotMatch(component, /activeTab\s*===\s*['"]review['"]/);
  assert.doesNotMatch(component, /setActiveTab\(['"]review['"]\)/);
  assert.doesNotMatch(component, />\s*Đánh giá\s*</);
  assert.doesNotMatch(component, /Chưa có đánh giá nào cho sản phẩm này/);
});
