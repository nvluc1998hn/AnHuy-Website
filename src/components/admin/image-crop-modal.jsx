(function () {
const {
  useState: cropUseState,
  useEffect: cropUseEffect,
  useRef: cropUseRef,
  useMemo: cropUseMemo,
} = React;

// Các khung căn ảnh (aspect = rộng / cao). Khung tròn xuất ảnh vuông,
// phần tròn chỉ là khung xem trước giống ảnh đại diện Zalo.
const CROP_FRAMES = {
  circle: { label: 'Tròn', aspect: 1, round: true },
  square: { label: 'Vuông 1:1', aspect: 1 },
  portrait: { label: 'Dọc 4:5', aspect: 4 / 5 },
  landscape: { label: 'Ngang 16:9', aspect: 16 / 9 },
};

const MAX_OUTPUT_EDGE = 1600;
const MIN_ZOOM = 1;
const MAX_ZOOM = 4;

function clampValue(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function getCropName(fileName, extension) {
  const base = String(fileName || 'image')
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase();
  return `${base || 'image'}-crop.${extension}`;
}

function canvasToImageFile(canvas, originalName) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((webpBlob) => {
      // Trình duyệt không hỗ trợ webp sẽ trả về blob png — chuyển sang jpeg.
      if (webpBlob && webpBlob.type === 'image/webp') {
        resolve(new File([webpBlob], getCropName(originalName, 'webp'), { type: 'image/webp' }));
        return;
      }
      canvas.toBlob((jpegBlob) => {
        if (!jpegBlob) {
          reject(new Error('Không cắt được ảnh.'));
          return;
        }
        resolve(new File([jpegBlob], getCropName(originalName, 'jpg'), { type: 'image/jpeg' }));
      }, 'image/jpeg', 0.92);
    }, 'image/webp', 0.9);
  });
}

function ImageCropModal({ files, defaultFrame = 'square', title = 'Căn chỉnh ảnh', onCancel, onComplete }) {
  const fileList = cropUseMemo(() => [...(files || [])].filter(Boolean), [files]);
  const [index, setIndex] = cropUseState(0);
  const [frameKey, setFrameKey] = cropUseState(CROP_FRAMES[defaultFrame] ? defaultFrame : 'square');
  const [image, setImage] = cropUseState(null);
  const [zoom, setZoom] = cropUseState(1);
  const [offset, setOffset] = cropUseState({ x: 0, y: 0 });
  const [processing, setProcessing] = cropUseState(false);
  const [loadError, setLoadError] = cropUseState('');

  const stageRef = cropUseRef(null);
  const dragRef = cropUseRef(null);
  const resultsRef = cropUseRef([]);
  const zoomRef = cropUseRef(zoom);
  zoomRef.current = zoom;

  const stageSize = cropUseMemo(
    () => Math.max(240, Math.min(380, (window.innerWidth || 380) - 72)),
    []
  );
  const frame = CROP_FRAMES[frameKey];
  const frameWidth = frame.aspect >= 1 ? stageSize : Math.round(stageSize * frame.aspect);
  const frameHeight = frame.aspect >= 1 ? Math.round(stageSize / frame.aspect) : stageSize;

  const currentFile = fileList[index] || null;
  const baseScale = image
    ? Math.max(frameWidth / image.naturalWidth, frameHeight / image.naturalHeight)
    : 1;
  const displayScale = baseScale * zoom;

  function clampOffset(nextOffset, nextZoom = zoomRef.current) {
    if (!image) return nextOffset;
    const scale = baseScale * nextZoom;
    const maxX = Math.max(0, (image.naturalWidth * scale - frameWidth) / 2);
    const maxY = Math.max(0, (image.naturalHeight * scale - frameHeight) / 2);
    return {
      x: clampValue(nextOffset.x, -maxX, maxX),
      y: clampValue(nextOffset.y, -maxY, maxY),
    };
  }

  // Nạp ảnh hiện tại trong hàng đợi.
  cropUseEffect(() => {
    if (!currentFile) return undefined;

    let cancelled = false;
    const url = URL.createObjectURL(currentFile);
    const nextImage = new Image();

    setImage(null);
    setLoadError('');
    setZoom(1);
    setOffset({ x: 0, y: 0 });

    nextImage.onload = () => {
      if (!cancelled) setImage(nextImage);
    };
    nextImage.onerror = () => {
      if (!cancelled) setLoadError('Không đọc được ảnh này.');
    };
    nextImage.src = url;

    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [currentFile]);

  // Đổi khung hoặc zoom thì kéo ảnh về trong giới hạn khung.
  cropUseEffect(() => {
    setOffset((current) => clampOffset(current));
  }, [frameKey, zoom, image]);

  // Zoom bằng con lăn chuột (phải gắn thủ công vì React đặt wheel là passive).
  cropUseEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;

    function handleWheel(event) {
      event.preventDefault();
      setZoom((current) => clampValue(current - event.deltaY * 0.0016, MIN_ZOOM, MAX_ZOOM));
    }

    stage.addEventListener('wheel', handleWheel, { passive: false });
    return () => stage.removeEventListener('wheel', handleWheel);
  }, []);

  cropUseEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onCancel?.();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  function handlePointerDown(event) {
    if (!image) return;
    event.preventDefault();
    dragRef.current = { startX: event.clientX, startY: event.clientY, originX: offset.x, originY: offset.y };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }

  function handlePointerMove(event) {
    const drag = dragRef.current;
    if (!drag) return;
    setOffset(clampOffset({
      x: drag.originX + (event.clientX - drag.startX),
      y: drag.originY + (event.clientY - drag.startY),
    }));
  }

  function handlePointerUp() {
    dragRef.current = null;
  }

  function finishWith(file) {
    resultsRef.current = [...resultsRef.current, file];
    if (index + 1 < fileList.length) {
      setIndex(index + 1);
      return;
    }
    onComplete?.(resultsRef.current);
  }

  async function handleConfirm() {
    if (!image || !currentFile || processing) return;

    setProcessing(true);
    try {
      const sourceWidth = frameWidth / displayScale;
      const sourceHeight = frameHeight / displayScale;
      const sourceX = clampValue(
        image.naturalWidth / 2 - offset.x / displayScale - sourceWidth / 2,
        0,
        Math.max(0, image.naturalWidth - sourceWidth)
      );
      const sourceY = clampValue(
        image.naturalHeight / 2 - offset.y / displayScale - sourceHeight / 2,
        0,
        Math.max(0, image.naturalHeight - sourceHeight)
      );

      const outputScale = Math.min(1, MAX_OUTPUT_EDGE / Math.max(sourceWidth, sourceHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(sourceWidth * outputScale));
      canvas.height = Math.max(1, Math.round(sourceHeight * outputScale));

      const context = canvas.getContext('2d');
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, canvas.width, canvas.height);

      finishWith(await canvasToImageFile(canvas, currentFile.name));
    } catch (error) {
      setLoadError(error.message || 'Không cắt được ảnh.');
    } finally {
      setProcessing(false);
    }
  }

  if (!fileList.length) return null;

  const imageStyle = image
    ? {
        width: `${image.naturalWidth * displayScale}px`,
        height: `${image.naturalHeight * displayScale}px`,
        transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
      }
    : null;

  return (
    <div className="crop-overlay" role="dialog" aria-modal="true" aria-label={title}>
      <div className="crop-panel">
        <div className="crop-head">
          <h3>{title}</h3>
          {fileList.length > 1 && <span className="crop-progress">Ảnh {index + 1}/{fileList.length}</span>}
        </div>

        <div className="crop-frame-picker">
          {Object.entries(CROP_FRAMES).map(([key, option]) => (
            <button
              key={key}
              type="button"
              className={key === frameKey ? 'active' : ''}
              onClick={() => setFrameKey(key)}
            >
              {option.label}
            </button>
          ))}
        </div>

        <div
          ref={stageRef}
          className="crop-stage"
          style={{ width: `${stageSize}px`, height: `${stageSize}px` }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {image && currentFile && (
            <img src={image.src} alt={currentFile.name} draggable="false" style={imageStyle} />
          )}
          {!image && !loadError && <span className="crop-hint">Đang tải ảnh...</span>}
          {loadError && <span className="crop-hint crop-error">{loadError}</span>}
          <div
            className={`crop-mask${frame.round ? ' round' : ''}`}
            style={{ width: `${frameWidth}px`, height: `${frameHeight}px` }}
          ></div>
        </div>

        <label className="crop-zoom">
          Thu phóng
          <input
            type="range"
            min={MIN_ZOOM * 100}
            max={MAX_ZOOM * 100}
            value={Math.round(zoom * 100)}
            onChange={(event) => setZoom(Number(event.target.value) / 100)}
            disabled={!image}
          />
        </label>
        <p className="crop-help">Kéo ảnh để căn vị trí, lăn chuột hoặc dùng thanh trượt để thu phóng.</p>

        <div className="crop-actions">
          <button type="button" className="crop-cancel" onClick={onCancel} disabled={processing}>
            Hủy
          </button>
          <button
            type="button"
            className="crop-keep"
            onClick={() => currentFile && finishWith(currentFile)}
            disabled={processing || !currentFile}
          >
            Dùng ảnh gốc
          </button>
          <button type="button" className="crop-confirm" onClick={handleConfirm} disabled={processing || !image}>
            {processing ? 'Đang cắt...' : (index + 1 < fileList.length ? 'Cắt & tiếp tục' : 'Cắt & hoàn tất')}
          </button>
        </div>
      </div>
    </div>
  );
}

window.ImageCropModal = ImageCropModal;
})();
