(function () {
const { useEffect: rteUseEffect, useRef: rteUseRef } = React;

// Wrapper React (buildless) cho CKEditor 5 tải từ CDN (window.CKEDITOR).
// Giữ nguyên API cũ: { value, onChange, placeholder } và tên window.RichTextEditor
// nên form admin không cần đổi. Nội dung lưu/đọc dưới dạng HTML.
function RichTextEditor({ value, onChange, placeholder }) {
  const wrapRef = rteUseRef(null);
  const editorRef = rteUseRef(null);
  const onChangeRef = rteUseRef(onChange);
  const valueRef = rteUseRef(value);
  onChangeRef.current = onChange;
  valueRef.current = value;

  // Khởi tạo CKEditor một lần. Tạo phần tử con imperatively để React không
  // "đụng" vào DOM nội bộ của CKEditor (tránh lỗi reconcile).
  rteUseEffect(() => {
    const CK = window.CKEDITOR;
    if (!CK || !wrapRef.current) {
      // eslint-disable-next-line no-console
      console.error('CKEditor chưa tải được từ CDN.');
      return undefined;
    }

    const {
      ClassicEditor, Essentials, Paragraph, Heading,
      Bold, Italic, Underline, FontSize, Alignment, List, Link,
    } = CK;

    const holder = document.createElement('div');
    wrapRef.current.appendChild(holder);

    let destroyed = false;
    let instance = null;

    ClassicEditor.create(holder, {
      plugins: [Essentials, Paragraph, Heading, Bold, Italic, Underline, FontSize, Alignment, List, Link],
      toolbar: [
        'undo', 'redo', '|',
        'heading', '|',
        'bold', 'italic', 'underline', '|',
        'fontSize', '|',
        'alignment', '|',
        'bulletedList', 'numberedList', '|',
        'link',
      ],
      fontSize: { options: [13, 16, 'default', 19, 24, 30], supportAllValues: false },
      placeholder: placeholder || '',
    }).then((editor) => {
      if (destroyed) { editor.destroy(); return; }
      instance = editor;
      editorRef.current = editor;
      editor.setData(valueRef.current || '');
      editor.model.document.on('change:data', () => {
        onChangeRef.current(editor.getData());
      });
    }).catch((error) => {
      // eslint-disable-next-line no-console
      console.error('Không khởi tạo được CKEditor:', error);
    });

    return () => {
      destroyed = true;
      editorRef.current = null;
      const cleanup = instance ? instance.destroy() : Promise.resolve();
      cleanup.catch(() => {}).then(() => { if (holder.parentNode) holder.remove(); });
    };
  }, []);

  // Đồng bộ khi giá trị bên ngoài đổi (vd chọn sản phẩm khác để sửa). Không ghi
  // đè khi editor đang được focus để con trỏ không nhảy trong lúc gõ.
  rteUseEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const incoming = value || '';
    if (incoming !== editor.getData() && !editor.editing.view.document.isFocused) {
      editor.setData(incoming);
    }
  }, [value]);

  return <div className="rte-ck" ref={wrapRef} />;
}

window.RichTextEditor = RichTextEditor;
})();
