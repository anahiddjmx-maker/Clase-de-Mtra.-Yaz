import express from 'express';
import type { Request, Response } from 'express';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

interface FormatSpec {
  ext: string;
  mime: string;
}

const FORMAT_SPECS: Record<string, FormatSpec> = {
  mp4: { ext: 'mp4', mime: 'video/mp4' },
  webm: { ext: 'webm', mime: 'video/webm' },
  mov: { ext: 'mov', mime: 'video/quicktime' },
  mkv: { ext: 'mkv', mime: 'video/x-matroska' },
  gif: { ext: 'gif', mime: 'image/gif' },
  mp3: { ext: 'mp3', mime: 'audio/mpeg' },
};

function hasAudioStream(inputPath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = spawn('ffprobe', [
      '-v', 'error',
      '-select_streams', 'a',
      '-show_entries', 'stream=codec_type',
      '-of', 'csv=p=0',
      inputPath,
    ]);
    let output = '';
    probe.stdout.on('data', (chunk: Buffer) => {
      output += chunk.toString();
    });
    probe.on('close', () => {
      resolve(output.trim().length > 0);
    });
    probe.on('error', () => {
      resolve(false);
    });
  });
}

function buildFfmpegArgs(
  inputPath: string,
  outputPath: string,
  format: string,
  quality: string,
  scale: string,
  hasAudio: boolean
): string[] {
  const args: string[] = ['-y', '-i', inputPath];

  // Ensure even dimensions for H.264 / VP9 codecs
  let scaleFilter = "scale=trunc(iw/2)*2:trunc(ih/2)*2";
  if (scale === '1080p') {
    scaleFilter = "scale='min(1920,iw)':-2:flags=lanczos";
  } else if (scale === '720p') {
    scaleFilter = "scale='min(1280,iw)':-2:flags=lanczos";
  } else if (scale === '480p') {
    scaleFilter = "scale='min(854,iw)':-2:flags=lanczos";
  }

  const crfH264 = quality === 'high' ? '18' : quality === 'compact' ? '26' : '21';
  const crfVp9 = quality === 'high' ? '24' : quality === 'compact' ? '34' : '30';
  const audioBitrate = quality === 'high' ? '256k' : quality === 'compact' ? '128k' : '192k';

  if (format === 'mp4') {
    args.push(
      '-vf', scaleFilter,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', crfH264,
      '-pix_fmt', 'yuv420p',
      '-movflags', '+faststart'
    );
    if (hasAudio) {
      args.push('-c:a', 'aac', '-b:a', audioBitrate);
    } else {
      args.push('-an');
    }
    args.push('-f', 'mp4', outputPath);
    return args;
  }

  if (format === 'mov') {
    args.push(
      '-vf', scaleFilter,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', crfH264,
      '-pix_fmt', 'yuv420p'
    );
    if (hasAudio) {
      args.push('-c:a', 'aac', '-b:a', audioBitrate);
    } else {
      args.push('-an');
    }
    args.push('-f', 'mov', outputPath);
    return args;
  }

  if (format === 'mkv') {
    args.push(
      '-vf', scaleFilter,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', crfH264,
      '-pix_fmt', 'yuv420p'
    );
    if (hasAudio) {
      args.push('-c:a', 'aac', '-b:a', audioBitrate);
    } else {
      args.push('-an');
    }
    args.push('-f', 'matroska', outputPath);
    return args;
  }

  if (format === 'webm') {
    args.push(
      '-vf', scaleFilter,
      '-c:v', 'libvpx-vp9',
      '-crf', crfVp9,
      '-b:v', '0',
      '-deadline', 'realtime',
      '-cpu-used', '4',
      '-row-mt', '1'
    );
    if (hasAudio) {
      args.push('-c:a', 'libopus', '-b:a', audioBitrate);
    } else {
      args.push('-an');
    }
    args.push('-f', 'webm', outputPath);
    return args;
  }

  if (format === 'gif') {
    const gifFps = quality === 'high' ? '20' : quality === 'compact' ? '10' : '15';
    const maxWidth = scale === '480p' ? '480' : scale === '720p' ? '720' : '960';
    args.push(
      '-vf',
      `fps=${gifFps},scale='min(${maxWidth},iw)':-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer`,
      '-loop', '0',
      '-f', 'gif',
      outputPath
    );
    return args;
  }

  if (format === 'mp3') {
    args.push(
      '-vn',
      '-c:a', 'libmp3lame',
      '-b:a', audioBitrate,
      '-f', 'mp3',
      outputPath
    );
    return args;
  }

  return args;
}

async function startServer() {
  const app = express();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/transcode', async (req: Request, res: Response) => {
    const format = String(req.query.format || 'mp4').toLowerCase();
    const quality = String(req.query.quality || 'balanced').toLowerCase();
    const scale = String(req.query.scale || 'original').toLowerCase();
    const baseName = String(req.query.filename || 'grabacion')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 64) || 'grabacion';

    const spec = FORMAT_SPECS[format];
    if (!spec) {
      res.status(400).json({ error: 'Formato de exportación no soportado.' });
      return;
    }

    const jobId = crypto.randomUUID();
    const tempDir = os.tmpdir();
    const inputPath = path.join(tempDir, `captura-in-${jobId}.bin`);
    const outputPath = path.join(tempDir, `captura-out-${jobId}.${spec.ext}`);

    const cleanup = () => {
      fs.promises.unlink(inputPath).catch(() => {});
      fs.promises.unlink(outputPath).catch(() => {});
    };

    try {
      await new Promise<void>((resolve, reject) => {
        const writeStream = fs.createWriteStream(inputPath);
        req.pipe(writeStream);
        writeStream.on('finish', resolve);
        writeStream.on('error', reject);
        req.on('error', reject);
      });

      const stats = await fs.promises.stat(inputPath);
      if (stats.size === 0) {
        cleanup();
        res.status(400).json({ error: 'El archivo de grabación está vacío.' });
        return;
      }

      const audioPresent = await hasAudioStream(inputPath);
      if (format === 'mp3' && !audioPresent) {
        cleanup();
        res.status(400).json({
          error: 'La grabación no contiene ninguna pista de audio para extraer como MP3.',
        });
        return;
      }

      const ffmpegArgs = buildFfmpegArgs(
        inputPath,
        outputPath,
        format,
        quality,
        scale,
        audioPresent
      );

      await new Promise<void>((resolve, reject) => {
        const ff = spawn('ffmpeg', ffmpegArgs);
        let stderr = '';
        ff.stderr.on('data', (chunk: Buffer) => {
          stderr += chunk.toString();
          if (stderr.length > 4000) {
            stderr = stderr.slice(-4000);
          }
        });
        ff.on('close', (code) => {
          if (code === 0) {
            resolve();
          } else {
            reject(new Error(`FFmpeg terminó con código ${code}: ${stderr}`));
          }
        });
        ff.on('error', reject);
      });

      const outStat = await fs.promises.stat(outputPath);
      res.setHeader('Content-Type', spec.mime);
      res.setHeader('Content-Length', String(outStat.size));
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${baseName}.${spec.ext}"`
      );

      const readStream = fs.createReadStream(outputPath);
      readStream.pipe(res);
      readStream.on('close', cleanup);
      readStream.on('error', () => {
        cleanup();
        if (!res.headersSent) {
          res.status(500).json({ error: 'Error al enviar el archivo exportado.' });
        }
      });
    } catch (err) {
      cleanup();
      const message = err instanceof Error ? err.message : 'Error al procesar el video.';
      console.error('[transcode]', message);
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      }
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Captura Studio server listening on http://localhost:${PORT}`);
  });
}

startServer();
