import fs from 'node:fs';
import path from 'node:path';

interface PdfPage {
  content: string;
  resources: string;
}

function pdfDocument(pages: PdfPage[], extraObjects: Buffer[] = [], outlinesID?: number): Buffer {
  const objects: Buffer[] = [];
  const firstPageID = 4 + extraObjects.length;
  const pageIDs = pages.map((_, index) => firstPageID + index * 2);
  objects[1] = Buffer.from(
    `<< /Type /Catalog /Pages 2 0 R${outlinesID ? ` /Outlines ${outlinesID} 0 R` : ''} >>`,
    'latin1'
  );
  objects[2] = Buffer.from(
    `<< /Type /Pages /Kids [${pageIDs.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    'latin1'
  );
  objects[3] = Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', 'latin1');
  extraObjects.forEach((object, index) => {
    objects[4 + index] = object;
  });
  pages.forEach((page, index) => {
    objects[pageIDs[index]] = Buffer.from(
      '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] ' +
        `/Resources ${page.resources} /Contents ${pageIDs[index] + 1} 0 R >>`,
      'latin1'
    );
    objects[pageIDs[index] + 1] = Buffer.from(
      `<< /Length ${page.content.length} >>\nstream\n${page.content}\nendstream`,
      'latin1'
    );
  });

  const chunks: Buffer[] = [Buffer.from('%PDF-1.5\n', 'latin1')];
  let length = chunks[0].length;
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id += 1) {
    offsets[id] = length;
    const chunk = Buffer.concat([
      Buffer.from(`${id} 0 obj\n`, 'latin1'),
      objects[id],
      Buffer.from('\nendobj\n', 'latin1')
    ]);
    chunks.push(chunk);
    length += chunk.length;
  }
  let trailer = `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) {
    trailer += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  trailer += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`;
  chunks.push(Buffer.from(trailer, 'latin1'));
  return Buffer.concat(chunks);
}

function textPage(text: string): PdfPage {
  return { content: `BT /F1 36 Tf 72 700 Td (${text}) Tj ET`, resources: '<< /Font << /F1 3 0 R >> >>' };
}

export const pdfFixturePages = ['First page', 'Second page', 'Third page'];

export function writePdfFixture(dir: string, filename = 'field-notes.pdf'): string {
  const file = path.join(dir, filename);
  const outline = [
    '<< /Type /Outlines /First 5 0 R /Last 7 0 R /Count 3 >>',
    '<< /Title (Opening) /Parent 4 0 R /Next 7 0 R /First 6 0 R /Last 6 0 R /Count 1 /Dest [0 /Fit] >>',
    '<< /Title (Closing) /Parent 5 0 R /Dest [12 0 R /Fit] >>',
    '<< /Title (Website) /Parent 4 0 R /Prev 5 0 R /A << /S /URI /URI (https://example.com/) >> >>'
  ].map((object) => Buffer.from(object, 'latin1'));
  fs.writeFileSync(file, pdfDocument(pdfFixturePages.map(textPage), outline, 4));
  return file;
}

const blackSquareJpx = Buffer.from(
  'AAAADGpQICANCocKAAAAFGZ0eXBqcDIgAAAAAGpwMiAAAAAtanAyaAAAABZpaGRyAAAAQAAAAEAAAQcHAAAAAAAPY29scgEAAAAAABEAAAItanAyY/9P/1EAKQAAAAAAQAAAAEAAAAAAAAAAAAAAAEAAAABAAAAAAAAAAAAAAQcBAf9SAAwAAAABAAUEBAAB/1wAE0BASEhQSEhQSEhQSEhQSEhQ/2QAJQABQ3JlYXRlZCBieSBPcGVuSlBFRyB2ZXJzaW9uIDIuNS40/5AACgAAAAABrAAB/5PfgDAK1FD1XX/PwBZ+ANH4AoAPu6fr2g+4Y3ReNxCFSWZFz8BOfgJwfUIgCeP778RcJJ8BzwygrQ6MiojTXxz9f83H5SnH3dznwSmQx9jSh1UReILtaTGOwcgL9eO5PxmAp8/Afn4EEPtEwBnKqaMXQCvx/iCCIHP85T60u8tyx2pJ7Se0nouX8o8g3Q2WXY5MOaPwK6+pR/t32Bj4FXX5wS+riVf5SQGcfxXzFmFFWHCxUGyDiThwOVvtIz/PwK5+BRD7RUBy01r7W2BKe8CYgFbZMRUEgp7997Tvbu2Qq5YHyBSp0SRm9JexkbI8i/9/LkLc3vDiPGM3FWo+/tjHo6obMRMBwIgrMMkxpUOKLVt2BEThXQUm7yTLowINkWST7AO77UvA+ViiSgEbvM/Avn4FkPtDALWgAJg85tni8jE+3LBRUmuaywxRx+EioDkksGw1s0+27zfN8bpVRW3YBJRyK26/ljin2myJnUuYKNzJ5YJsiheRfwVIRfzF61ZyoRnf/VNUdruE7qrvctu6q7+UA/w6XT+bgxMbYo//2Q==',
  'base64'
);

const blackSquareJbig2 = Buffer.from(
  'AAAAADAAAQAAABMAAABAAAAAQAAAAAAAAAAAAAAAAAAAASYAAQAAACUAAABAAAAAQAAAAAAAAAAAAAH//zUDV///////////////4//+AAAAAjEAAQAAAAA=',
  'base64'
);

function imageXObject(filter: string, data: Buffer, colorSpace = ''): Buffer {
  return Buffer.concat([
    Buffer.from(
      `<< /Type /XObject /Subtype /Image /Width 64 /Height 64${colorSpace} /Filter /${filter} /Length ${data.length} >>\nstream\n`,
      'latin1'
    ),
    data,
    Buffer.from('\nendstream', 'latin1')
  ]);
}

function imagePage(objectID: number): PdfPage {
  return {
    content: 'q 448 0 0 448 82 252 cm /Im1 Do Q',
    resources: `<< /XObject << /Im1 ${objectID} 0 R >> >>`
  };
}

export function writeScannedPdfFixture(dir: string, filename = 'scanned.pdf'): string {
  const file = path.join(dir, filename);
  const images = [
    imageXObject('JPXDecode', blackSquareJpx),
    imageXObject('JBIG2Decode', blackSquareJbig2, ' /ColorSpace /DeviceGray /BitsPerComponent 1')
  ];
  fs.writeFileSync(file, pdfDocument([imagePage(4), imagePage(5)], images));
  return file;
}
