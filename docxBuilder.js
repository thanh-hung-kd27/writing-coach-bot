/**
 * Minimal zero-dependency OOXML (.docx) generator using standard ZIP (STORE method + CRC32).
 * Guarantees exact verbatim user essay export with optional clearly separated examiner feedback.
 */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createZipBuffer(files) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, 'utf8');
    const dataBuf = Buffer.isBuffer(file.content) ? file.content : Buffer.from(file.content, 'utf8');
    const checksum = crc32(dataBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(0, 8);      // STORE (no compression)
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralChunks.reduce((sum, b) => sum + b.length, 0);
  const endRecord = Buffer.alloc(22);
  endRecord.writeUInt32LE(0x06054b50, 0);
  endRecord.writeUInt16LE(0, 4);
  endRecord.writeUInt16LE(0, 6);
  endRecord.writeUInt16LE(files.length, 8);
  endRecord.writeUInt16LE(files.length, 10);
  endRecord.writeUInt32LE(centralSize, 12);
  endRecord.writeUInt32LE(offset, 16);
  endRecord.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, endRecord]);
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function makeRun(text, { bold = false, italic = false, sizeHalfPt = 22, color = '111827' } = {}) {
  const props = [];
  if (bold) props.push('<w:b/>');
  if (italic) props.push('<w:i/>');
  if (sizeHalfPt) props.push(`<w:sz w:val="${sizeHalfPt}"/><w:szCs w:val="${sizeHalfPt}"/>`);
  if (color) props.push(`<w:color w:val="${color}"/>`);
  const rPr = props.length ? `<w:rPr>${props.join('')}</w:rPr>` : '';
  return `<w:r>${rPr}<w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function makeParagraph(runsXml, { spaceBefore = 0, spaceAfter = 140, borderBottom = false } = {}) {
  const borderXml = borderBottom
    ? '<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="E5E7EB"/></w:pBdr>'
    : '';
  return `<w:p><w:pPr>${borderXml}<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="320" w:lineRule="auto"/></w:pPr>${runsXml}</w:p>`;
}

/**
 * Builds a valid .docx Buffer containing:
 * 1. Metadata + Verbatim User-Written Essay (always exact, never overwritten by AI).
 * 2. Optional separated Examiner Feedback & Refined Version section (only when explicitly requested).
 */
function buildEssayDocx({
  taskLabel = 'IELTS Writing Task 2',
  prompt = '',
  wordCount = 0,
  exportedAt = new Date().toLocaleString('vi-VN'),
  userEssay = '',
  includeAnalysis = false,
  evaluation = null
}) {
  const paragraphsXml = [];

  // Title & Metadata
  paragraphsXml.push(
    makeParagraph(makeRun(taskLabel, { bold: true, sizeHalfPt: 30, color: '111827' }), {
      spaceAfter: 100,
      borderBottom: true
    })
  );

  const metaLines = [
    `Số từ bài viết gốc: ${wordCount} từ`,
    `Thời điểm xuất: ${exportedAt}`
  ];
  if (prompt && prompt.trim()) {
    metaLines.unshift(`Đề bài: ${prompt.trim()}`);
  }
  for (const line of metaLines) {
    paragraphsXml.push(makeParagraph(makeRun(line, { sizeHalfPt: 20, color: '4B5563' }), { spaceAfter: 60 }));
  }

  // Section 1: Exact Verbatim User Essay
  paragraphsXml.push(
    makeParagraph(makeRun('BÀI VIẾT GỐC CỦA NGƯỜI DÙNG', { bold: true, sizeHalfPt: 22, color: '1D4ED8' }), {
      spaceBefore: 200,
      spaceAfter: 100
    })
  );

  const rawLines = String(userEssay || '').replace(/\r\n/g, '\n').split('\n');
  for (const line of rawLines) {
    paragraphsXml.push(makeParagraph(makeRun(line, { sizeHalfPt: 22, color: '111827' }), { spaceAfter: 120 }));
  }

  // Section 2 (Optional & Clearly Separated): Examiner Feedback & Refined Suggestion
  if (includeAnalysis && evaluation && evaluation.scores) {
    const taskCrit = evaluation.meta?.taskType === 'task1' ? 'Task Achievement' : 'Task Response';
    paragraphsXml.push(
      makeParagraph(
        makeRun('PHẦN THAM KHẢO: NHẬN XÉT KHẢO THÍ & GỢI Ý SỬA (TÁCH RIÊNG KHỎI BÀI GỐC)', {
          bold: true,
          sizeHalfPt: 22,
          color: '6B7280'
        }),
        { spaceBefore: 320, spaceAfter: 100, borderBottom: true }
      )
    );

    paragraphsXml.push(
      makeParagraph(
        makeRun(
          `Overall Band: ${Number(evaluation.scores.overall).toFixed(1)} / 9.0  |  ` +
            `${taskCrit}: ${Number(evaluation.scores.taskAchievement).toFixed(1)}  ·  ` +
            `CC: ${Number(evaluation.scores.coherenceCohesion).toFixed(1)}  ·  ` +
            `LR: ${Number(evaluation.scores.lexicalResource).toFixed(1)}  ·  ` +
            `GRA: ${Number(evaluation.scores.grammaticalRange).toFixed(1)}`,
          { bold: true, sizeHalfPt: 21, color: '111827' }
        ),
        { spaceAfter: 100 }
      )
    );

    const strengths = evaluation.executiveSummary?.strengths || [];
    const weaknesses = evaluation.executiveSummary?.weaknesses || [];
    const improvements = evaluation.executiveSummary?.improvements || [];
    if (strengths.length) {
      paragraphsXml.push(makeParagraph(makeRun('Điểm mạnh thực sự:', { bold: true, sizeHalfPt: 21 }), { spaceAfter: 40 }));
      for (const s of strengths) {
        paragraphsXml.push(makeParagraph(makeRun(`• ${s}`, { sizeHalfPt: 20, color: '374151' }), { spaceAfter: 40 }));
      }
    }
    if (weaknesses.length) {
      paragraphsXml.push(makeParagraph(makeRun('Điểm yếu:', { bold: true, sizeHalfPt: 21 }), { spaceBefore: 80, spaceAfter: 40 }));
      for (const w of weaknesses) {
        paragraphsXml.push(makeParagraph(makeRun(`• ${w}`, { sizeHalfPt: 20, color: '374151' }), { spaceAfter: 40 }));
      }
    }
    if (improvements.length) {
      paragraphsXml.push(makeParagraph(makeRun('Nên cải thiện (liên quan đến điểm yếu):', { bold: true, sizeHalfPt: 21, color: '1D4ED8' }), { spaceBefore: 80, spaceAfter: 40 }));
      for (const im of improvements) {
        paragraphsXml.push(
          makeParagraph(
            makeRun(`• ${im.relatedTo ? `${im.relatedTo}: ` : ''}`, { bold: true, sizeHalfPt: 20, color: '111827' }) +
              makeRun(im.action || String(im), { sizeHalfPt: 20, color: '374151' }),
            { spaceAfter: 40 }
          )
        );
      }
    }

    const anns = evaluation.annotations || [];
    if (anns.length) {
      paragraphsXml.push(
        makeParagraph(makeRun(`Chi tiết lỗi & gợi ý sửa (${anns.length}):`, { bold: true, sizeHalfPt: 21 }), {
          spaceBefore: 120,
          spaceAfter: 60
        })
      );
      anns.forEach((a, i) => {
        paragraphsXml.push(
          makeParagraph(
            makeRun(`${i + 1}. [${a.categoryLabel}] "${a.spanText}" → "${a.suggestion}"`, { bold: true, sizeHalfPt: 20 }) +
              makeRun(` — ${a.reason}`, { sizeHalfPt: 20, color: '4B5563' }),
            { spaceAfter: 60 }
          )
        );
      });
    }

    const refinedParas = evaluation.refinedVersion?.paragraphs || [];
    if (refinedParas.length) {
      paragraphsXml.push(
        makeParagraph(makeRun('Bài chỉnh đã qua chỉnh sửa (PhD Academic Style — chỉ để tham khảo):', { bold: true, sizeHalfPt: 21 }), {
          spaceBefore: 160,
          spaceAfter: 80
        })
      );
      for (const p of refinedParas) {
        const runs = (p.segments || [])
          .map((seg) =>
            makeRun(seg.text, {
              bold: Boolean(seg.changed),
              sizeHalfPt: 21,
              color: seg.changed ? '14532D' : '111827'
            })
          )
          .join('');
        paragraphsXml.push(makeParagraph(runs, { spaceAfter: 100 }));
      }
    }
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphsXml.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const relsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  return createZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: relsXml },
    { name: 'word/document.xml', content: documentXml }
  ]);
}

module.exports = {
  buildEssayDocx,
  createZipBuffer
};
