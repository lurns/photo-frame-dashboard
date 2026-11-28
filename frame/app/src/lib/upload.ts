// Downscale an image in the browser before upload, so the frame (limited RAM)
// never has to decode a full-resolution photo. Runs on the phone, which has CPU
// to spare. Returns a JPEG blob no wider/taller than `maxEdge`.

export async function resizeImage(file: File, maxEdge = 1600, quality = 0.85): Promise<Blob> {
	const bitmap = await createImageBitmap(file);
	const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
	const w = Math.round(bitmap.width * scale);
	const h = Math.round(bitmap.height * scale);

	const canvas = document.createElement('canvas');
	canvas.width = w;
	canvas.height = h;
	const ctx = canvas.getContext('2d');
	if (!ctx) throw new Error('Canvas 2D context unavailable');
	ctx.drawImage(bitmap, 0, 0, w, h);
	bitmap.close();

	return await new Promise<Blob>((resolve, reject) => {
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))),
			'image/jpeg',
			quality
		);
	});
}
