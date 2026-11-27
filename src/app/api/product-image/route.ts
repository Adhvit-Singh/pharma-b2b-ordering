import { NextResponse } from 'next/server';
import db from '@/lib/db';
import { getAdmin } from '@/lib/auth';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';

// Extension is chosen by us from the validated MIME type, never taken from the
// uploaded file name (which could be ".html" and serve a script from our origin).
const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};
const MAX_BYTES = 2 * 1024 * 1024;

/** Check the file really starts like the image type it claims to be. */
function looksLikeImage(buf: Buffer, type: string): boolean {
  if (type === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8;
  if (type === 'image/png') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (type === 'image/webp') return buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP';
  if (type === 'image/avif') return buf.subarray(4, 12).toString().startsWith('ftypavi');
  return false;
}

export async function POST(request: Request) {
  if (!(await getAdmin())) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const file = formData.get('file');
    const productId = Number(formData.get('productId'));

    if (!(file instanceof File) || !Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: 'A file and a valid productId are required' }, { status: 400 });
    }
    const ext = EXT_BY_TYPE[file.type];
    if (!ext) {
      return NextResponse.json({ error: 'Invalid file type. Use JPEG, PNG, WebP or AVIF.' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: 'File too large. Max 2MB.' }, { status: 400 });
    }
    if (!db.prepare('SELECT 1 FROM products WHERE id = ?').get(productId)) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!looksLikeImage(buffer, file.type)) {
      return NextResponse.json({ error: 'File content does not match its image type.' }, { status: 400 });
    }

    const uploadDir = path.join(process.cwd(), 'public', 'products');
    await mkdir(uploadDir, { recursive: true });
    const filename = `product_${productId}_${Date.now()}.${ext}`;
    await writeFile(path.join(uploadDir, filename), buffer);

    const imageUrl = `/products/${filename}`;
    db.prepare('UPDATE products SET image_url = ? WHERE id = ?').run(imageUrl, productId);
    return NextResponse.json({ success: true, image_url: imageUrl });
  } catch (err) {
    console.error('Image Upload Error:', err);
    return NextResponse.json({ error: 'Failed to upload image' }, { status: 500 });
  }
}
