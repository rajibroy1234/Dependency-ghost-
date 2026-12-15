import { useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import {
  ArrowDownToLine,
  Check,
  Code2,
  ImagePlus,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { quantizePixels, type CodeArtStyle } from './artwork/photo-to-code';
import { saveBlob } from './nativeAndroid';

type SourcePhoto = {
  image: HTMLImageElement;
  url: string;
  name: string;
  width: number;
  height: number;
};

const STYLE_OPTIONS: Array<{ id: CodeArtStyle; title: string; note: string; mark: string }> = [
  { id: 'pixel', title: 'Pixel art', note: 'Color blocks + palette reduction', mark: '▦' },
  { id: 'stipple', title: 'Stipple', note: 'Ink-like dots from light and shade', mark: '⠿' },
  { id: 'ascii', title: 'ASCII', note: 'Monospace characters build the image', mark: 'Aa' },
];
const MAX_EDGE = 1600;
const MAX_FILE_BYTES = 40 * 1024 * 1024;

export default function App() {
  const [photo, setPhoto] = useState<SourcePhoto | null>(null);
  const [style, setStyle] = useState<CodeArtStyle>('pixel');
  const [cellSize, setCellSize] = useState(10);
  const [colorLevels, setColorLevels] = useState(5);
  const [dither, setDither] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [notice, setNotice] = useState('');
  const [outputSize, setOutputSize] = useState<{ width: number; height: number } | null>(null);
  const pickerRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const noticeTimer = useRef<number | null>(null);

  const notify = (message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 3600);
  };

  useEffect(() => () => {
    if (photo) URL.revokeObjectURL(photo.url);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
  }, [photo]);

  const usePhotoFile = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('Choose an image file from your gallery.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      notify('That image is over 40 MB. Choose a smaller photo to keep processing smooth on your phone.');
      return;
    }

    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.decoding = 'async';
    image.onload = () => {
      if (!image.naturalWidth || !image.naturalHeight) {
        URL.revokeObjectURL(url);
        notify('This photo could not be opened. Try another image.');
        return;
      }
      setPhoto({
        image,
        url,
        name: file.name || 'gallery-photo',
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
      setOutputSize(null);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      notify('This photo could not be opened. Try a JPG, PNG, or WebP image.');
    };
    image.src = url;
  };

  const openGallery = () => pickerRef.current?.click();

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setDragActive(false);
    usePhotoFile(event.dataTransfer.files?.[0]);
  };

  useEffect(() => {
    if (!photo) return;
    setBusy(true);
    const frame = window.requestAnimationFrame(() => {
      try {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const scale = Math.min(1, MAX_EDGE / Math.max(photo.width, photo.height));
        const width = Math.max(1, Math.round(photo.width * scale));
        const height = Math.max(1, Math.round(photo.height * scale));
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Canvas rendering is not available on this device.');
        context.clearRect(0, 0, width, height);

        const sample = document.createElement('canvas');
        const characterWidth = style === 'ascii' ? cellSize * 0.62 : cellSize;
        const columns = Math.max(1, Math.ceil(width / characterWidth));
        const rows = Math.max(1, Math.ceil(height / cellSize));
        sample.width = columns;
        sample.height = rows;
        const sampleContext = sample.getContext('2d', { willReadFrequently: true });
        if (!sampleContext) throw new Error('Could not create a working canvas.');
        sampleContext.imageSmoothingEnabled = true;
        sampleContext.drawImage(photo.image, 0, 0, columns, rows);
        const source = sampleContext.getImageData(0, 0, columns, rows);
        const quantized = quantizePixels(source.data, columns, rows, colorLevels, dither && style !== 'ascii');

        if (style === 'pixel') {
          const reduced = sampleContext.createImageData(columns, rows);
          reduced.data.set(quantized);
          sampleContext.putImageData(reduced, 0, 0);
          context.imageSmoothingEnabled = false;
          context.drawImage(sample, 0, 0, width, height);
        } else if (style === 'stipple') {
          context.fillStyle = '#08090a';
          context.fillRect(0, 0, width, height);
          const cellWidth = width / columns;
          const cellHeight = height / rows;
          for (let y = 0; y < rows; y += 1) {
            for (let x = 0; x < columns; x += 1) {
              const index = (y * columns + x) * 4;
              const red = quantized[index];
              const green = quantized[index + 1];
              const blue = quantized[index + 2];
              const luminance = (0.2126 * red + 0.7152 * green + 0.0722 * blue) / 255;
              const radius = Math.max(0.65, Math.min(cellWidth, cellHeight) * (0.12 + (1 - luminance) * 0.36));
              context.fillStyle = `rgb(${red}, ${green}, ${blue})`;
              context.beginPath();
              context.arc((x + 0.5) * cellWidth, (y + 0.5) * cellHeight, radius, 0, Math.PI * 2);
              context.fill();
            }
          }
        } else {
          context.fillStyle = '#08090a';
          context.fillRect(0, 0, width, height);
          const cellWidth = width / columns;
          const cellHeight = height / rows;
          const ramp = ' .,:;irsXA253hMHGS#9B&@';
          context.font = `${Math.max(5, Math.round(cellSize * 1.02))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
          context.textBaseline = 'top';
          for (let y = 0; y < rows; y += 1) {
            for (let x = 0; x < columns; x += 1) {
              const index = (y * columns + x) * 4;
              const red = quantized[index];
              const green = quantized[index + 1];
              const blue = quantized[index + 2];
              const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
              const character = ramp[Math.round((1 - luminance / 255) * (ramp.length - 1))];
              if (character === ' ') continue;
              context.fillStyle = `rgb(${Math.min(255, red + 30)}, ${Math.min(255, green + 30)}, ${Math.min(255, blue + 30)})`;
              context.fillText(character, x * cellWidth, y * cellHeight);
            }
          }
        }
        setOutputSize({ width, height });
      } catch (error) {
        notify(error instanceof Error ? error.message : 'The photo could not be converted.');
      } finally {
        setBusy(false);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [photo, style, cellSize, colorLevels, dither]);

  const downloadArtwork = async () => {
    const canvas = canvasRef.current;
    if (!canvas || !photo) return;
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((result) => result ? resolve(result) : reject(new Error('PNG export failed.')), 'image/png');
      });
      const baseName = photo.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'photo';
      const path = await saveBlob(blob, `${baseName}-code-art.png`);
      notify(`PNG saved: ${path}`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the generated PNG.');
    }
  };

  const resetControls = () => {
    setStyle('pixel');
    setCellSize(10);
    setColorLevels(5);
    setDither(true);
  };

  return (
    <main className="photo-app">
      <header className="app-topbar">
        <a className="brand-lockup" href="#top" onClick={(event) => event.preventDefault()}>
          <span className="brand-symbol"><Code2 size={18} /></span>
          <span><b>CANVAS</b><small>2D CODE ART</small></span>
        </a>
        <span className="privacy-badge"><i /> PHOTO STAYS ON YOUR DEVICE</span>
      </header>

      <section className="app-content" id="top">
        <div className="intro-row">
          <div>
            <span className="eyebrow"><Sparkles size={13} /> PHOTO → CODE ART</span>
            <h1>Make your photo<br /><em>drawn by code.</em></h1>
            <p>Choose a real photo from your phone gallery. Canvas 2D turns it into pixel, stipple, or ASCII art—right on your device.</p>
          </div>
          {photo && <button className="primary-button choose-button" type="button" onClick={openGallery}><ImagePlus size={16} /> Choose another photo</button>}
        </div>

        <input
          ref={pickerRef}
          className="file-input"
          type="file"
          accept="image/*"
          aria-label="Choose a photo from your gallery"
          onChange={(event) => {
            usePhotoFile(event.currentTarget.files?.[0]);
            event.currentTarget.value = '';
          }}
        />

        {!photo ? (
          <section
            className={`upload-card ${dragActive ? 'drag-active' : ''}`}
            onDragOver={(event) => { event.preventDefault(); setDragActive(true); }}
            onDragLeave={() => setDragActive(false)}
            onDrop={onDrop}
          >
            <div className="upload-visual" aria-hidden="true"><ImagePlus size={30} /><span><Code2 size={15} /></span></div>
            <span className="eyebrow">YOUR PHOTO IS THE STARTING POINT</span>
            <h2>Pick a photo from your gallery</h2>
            <p>Choose a photo on your phone. It is converted into a code-drawn image without uploading it anywhere.</p>
            <button className="primary-button upload-button" type="button" onClick={openGallery}><Upload size={16} /> Choose from gallery</button>
            <span className="upload-hint">JPG · PNG · WEBP <i /> Up to 40 MB</span>
          </section>
        ) : (
          <div className="editor-grid">
            <section className="preview-panel">
              <div className="preview-heading">
                <div><span className="eyebrow"><i /> LIVE CONVERSION</span><h2>Your photo, rebuilt as code art</h2></div>
                <div className="photo-meta"><span>{photo.width} × {photo.height}</span><button className="icon-button" type="button" title="Remove photo" aria-label="Remove photo" onClick={() => { setPhoto(null); setOutputSize(null); }}><X size={16} /></button></div>
              </div>
              <div className="comparison-grid">
                <article className="image-frame source-frame">
                  <div className="frame-label"><span>01 / SOURCE PHOTO</span><span>{photo.name}</span></div>
                  <div className="image-stage"><img src={photo.url} alt={`Original photo ${photo.name}`} /></div>
                </article>
                <article className="image-frame result-frame">
                  <div className="frame-label"><span>02 / CODE-GENERATED</span><span>{style.toUpperCase()}</span></div>
                  <div className="image-stage output-stage">
                    <canvas ref={canvasRef} aria-label={`${style} code art conversion of ${photo.name}`} />
                    {busy && <div className="rendering-overlay"><LoaderCircle className="spinner" size={18} /> Rendering on device…</div>}
                  </div>
                </article>
              </div>
              <div className="preview-footer"><span><Check size={13} /> Processing stays on this phone</span><span>{outputSize ? `${outputSize.width} × ${outputSize.height} PNG` : 'Preparing canvas…'}</span></div>
            </section>

            <aside className="control-panel">
              <div className="control-heading"><span className="control-icon"><Sparkles size={17} /></span><div><span className="eyebrow">CONVERSION ENGINE</span><h2>Code controls</h2></div></div>
              <div className="control-section">
                <div className="section-label"><span>ART STYLE</span><span>03 MODES</span></div>
                <div className="style-list" role="radiogroup" aria-label="Code art style">
                  {STYLE_OPTIONS.map((option) => <button key={option.id} className={`style-option ${style === option.id ? 'selected' : ''}`} type="button" role="radio" aria-checked={style === option.id} onClick={() => setStyle(option.id)}>
                    <span className="style-mark">{option.mark}</span><span className="style-copy"><b>{option.title}</b><small>{option.note}</small></span>{style === option.id && <Check size={15} className="style-check" />}
                  </button>)}
                </div>
              </div>
              <div className="control-section range-section">
                <label className="range-heading" htmlFor="cell-size"><span>CODE CELL SIZE</span><b>{cellSize}px</b></label>
                <input id="cell-size" className="range-control" type="range" min="4" max="24" step="1" value={cellSize} onChange={(event) => setCellSize(Number(event.target.value))} style={{ background: `linear-gradient(90deg,#858dec ${((cellSize - 4) / 20) * 100}%,#3a3c45 ${((cellSize - 4) / 20) * 100}%)` }} />
                <div className="range-labels"><span>Finer detail</span><span>Bold marks</span></div>
              </div>
              <div className="control-section range-section">
                <label className="range-heading" htmlFor="color-levels"><span>COLOR LEVELS</span><b>{colorLevels}</b></label>
                <input id="color-levels" className="range-control" type="range" min="2" max="8" step="1" value={colorLevels} onChange={(event) => setColorLevels(Number(event.target.value))} style={{ background: `linear-gradient(90deg,#858dec ${((colorLevels - 2) / 6) * 100}%,#3a3c45 ${((colorLevels - 2) / 6) * 100}%)` }} />
                <div className="range-labels"><span>Limited palette</span><span>More color</span></div>
              </div>
              {style !== 'ascii' && <label className="toggle-row"><span><b>Error diffusion dithering</b><small>Blend tones with pixel patterns</small></span><input type="checkbox" checked={dither} onChange={(event) => setDither(event.target.checked)} /><i aria-hidden="true" /></label>}
              <div className="control-actions">
                <button className="primary-button download-button" type="button" onClick={() => void downloadArtwork()} disabled={busy || !outputSize}><ArrowDownToLine size={16} /> Download code art PNG</button>
                <button className="reset-button" type="button" onClick={resetControls}><RotateCcw size={14} /> Reset effects</button>
              </div>
              <p className="privacy-note"><span><Check size={12} /></span> Your photo is processed locally. No account, upload, or internet connection is needed for conversion.</p>
            </aside>
          </div>
        )}
      </section>
      <footer className="app-footer"><span>CANVAS 2D STUDIO <i /> PHOTO-TO-CODE-ART</span><span>LOCAL PROCESSING · PNG EXPORT</span></footer>
      {notice && <div className="toast" role="status">{notice}</div>}
    </main>
  );
}
