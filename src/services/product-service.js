(function () {
  function hasSupabaseConfig() {
    return Boolean(window.AppConfig?.supabaseUrl && window.AppConfig?.supabasePublishableKey);
  }

  function getSupabaseHeaders() {
    const publishableKey = window.AppConfig.supabasePublishableKey;
    const headers = {
      apikey: publishableKey,
      'Content-Type': 'application/json',
    };

    if (publishableKey.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${publishableKey}`;
    }

    return headers;
  }

  async function fetchJson(path) {
    const baseUrl = window.AppConfig.supabaseUrl.replace(/\/$/, '');
    const response = await fetch(`${baseUrl}/rest/v1/${path}`, {
      headers: getSupabaseHeaders(),
    });

    if (!response.ok) {
      throw new Error(`Supabase request failed: ${response.status}`);
    }

    return response.json();
  }

  function buildAssetUrl(image) {
    if (image?.public_url) return image.public_url;

    const baseUrl = window.AppConfig?.cdnBaseUrl?.replace(/\/$/, '');
    if (!baseUrl || !image?.storage_key) return '';
    return `${baseUrl}/${image.storage_key.replace(/^\//, '')}`;
  }

  async function getProductDetail(slug) {
    if (!hasSupabaseConfig() || !slug) return null;

    const products = await fetchJson(
      `products?select=id,category_id,name,slug,description,price,collection,material,size,care_guide,return_policy,status,created_at&slug=eq.${encodeURIComponent(slug)}&status=eq.published&limit=1`,
    );
    const product = products[0];
    if (!product) return null;

    const [images, relations] = await Promise.all([
      fetchJson(`product_images?select=id,product_id,storage_key,public_url,alt,is_primary,sort_order&product_id=eq.${product.id}&order=sort_order.asc`),
      fetchJson(`product_categories?select=product_id,category_id&product_id=eq.${product.id}`),
    ]);

    const categoryIds = [...new Set([
      product.category_id,
      ...relations.map((relation) => relation.category_id),
    ].filter(Boolean))];
    const categories = categoryIds.length
      ? await fetchJson(`categories?select=id,name,slug,parent_id,sort_order&is_active=eq.true&id=in.(${categoryIds.join(',')})&order=sort_order.asc`)
      : [];

    const gallery = images.map((image) => ({
      id: image.id,
      src: buildAssetUrl(image),
      alt: image.alt || product.name,
      is_primary: image.is_primary,
      storage_key: image.storage_key,
    }));

    return {
      ...product,
      categories,
      images: gallery,
      primaryImage: gallery.find((image) => image.is_primary) || gallery[0] || null,
    };
  }

  function getDescendantIds(categoryId, childrenByParentId) {
    return (childrenByParentId[categoryId] || []).reduce(
      (result, child) => result.concat(child.id, getDescendantIds(child.id, childrenByParentId)),
      [],
    );
  }

  // Sản phẩm liên quan: các sản phẩm khác cùng "nhóm" với sản phẩm đang xem.
  // Nhóm = danh mục cha của danh mục lá (vd lá "Hộp Khăn Giấy" -> nhóm "HỘP")
  // cùng toàn bộ nhánh con, để hiện được nhiều sản phẩm cùng loại. Loại chính nó.
  async function getRelatedProducts(product, limit = 4) {
    if (!hasSupabaseConfig() || !product?.id) return [];

    const leafId = product.category_id || (product.categories || [])[0]?.id;
    if (!leafId) return [];

    const allCategories = await fetchJson(
      'categories?select=id,parent_id,is_active&is_active=eq.true',
    );
    const byId = new Map(allCategories.map((category) => [category.id, category]));
    const childrenByParentId = allCategories.reduce((result, category) => {
      (result[category.parent_id] = result[category.parent_id] || []).push(category);
      return result;
    }, {});

    // Đi lên 1 cấp tới danh mục nhóm (nếu có cha), rồi gom cả nhánh con.
    const leaf = byId.get(leafId);
    const rootId = leaf?.parent_id && byId.has(leaf.parent_id) ? leaf.parent_id : leafId;
    const categoryIds = [...new Set([rootId, ...getDescendantIds(rootId, childrenByParentId)])];

    const [relations, directProducts] = await Promise.all([
      fetchJson(`product_categories?select=product_id&category_id=in.(${categoryIds.join(',')})`),
      fetchJson(`products?select=id&status=eq.published&category_id=in.(${categoryIds.join(',')})`),
    ]);
    const relatedIds = [...new Set([
      ...relations.map((relation) => relation.product_id),
      ...directProducts.map((item) => item.id),
    ])].filter((id) => id !== product.id);
    if (!relatedIds.length) return [];

    const idList = relatedIds.join(',');
    const [products, images] = await Promise.all([
      fetchJson(`products?select=id,name,slug,price,status,created_at&status=eq.published&id=in.(${idList})&order=created_at.desc`),
      fetchJson(`product_images?select=product_id,storage_key,public_url,alt,is_primary,sort_order&product_id=in.(${idList})&order=sort_order.asc`),
    ]);

    const primaryImages = images.reduce((result, image) => {
      if (!result[image.product_id] || image.is_primary) result[image.product_id] = image;
      return result;
    }, {});

    return products
      .filter((item) => item.id !== product.id)
      .slice(0, limit)
      .map((item) => ({
        id: item.id,
        name: item.name,
        slug: item.slug,
        price: item.price,
        image: buildAssetUrl(primaryImages[item.id]),
        alt: primaryImages[item.id]?.alt || item.name,
      }));
  }

  window.ProductService = {
    getProductDetail,
    getRelatedProducts,
  };
})();
