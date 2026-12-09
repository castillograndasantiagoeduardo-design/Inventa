'use client';

import React from 'react';

function renderizarInline(texto: string): React.ReactNode[] {
  const tokens = texto.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((parte, idx) => {
    if (parte.startsWith('**') && parte.endsWith('**') && parte.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-text">
          {parte.slice(2, -2)}
        </strong>
      );
    }
    if (parte.startsWith('`') && parte.endsWith('`') && parte.length > 2) {
      return (
        <code
          key={idx}
          className="font-mono text-xs px-1.5 py-0.5 rounded bg-slate-900/5 dark:bg-white/10 text-text"
        >
          {parte.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{parte}</React.Fragment>;
  });
}

/**
 * Renderizador mínimo de Markdown sin dependencias externas:
 * soporta encabezados (#..####), listas (- / * / 1.), negrita (font-semibold) y código en línea.
 */
export function MarkdownBasico({ texto }: { texto: string }) {
  const lineas = texto.split(/\r?\n/);
  const bloques: React.ReactNode[] = [];
  let i = 0;

  while (i < lineas.length) {
    const linea = lineas[i].trimEnd();
    const recorte = linea.trim();

    if (!recorte) {
      i++;
      continue;
    }

    const matchEncabezado = /^#{1,4}\s+(.+)$/.exec(recorte);
    if (matchEncabezado) {
      bloques.push(
        <p
          key={`h-${i}`}
          className="font-titulos font-semibold text-sm text-text mt-2 first:mt-0"
        >
          {renderizarInline(matchEncabezado[1])}
        </p>,
      );
      i++;
      continue;
    }

    if (/^[-*]\s+/.test(recorte)) {
      const items: string[] = [];
      while (i < lineas.length && /^\s*[-*]\s+/.test(lineas[i])) {
        items.push(lineas[i].replace(/^\s*[-*]\s+/, ''));
        i++;
      }
      bloques.push(
        <ul key={`ul-${i}`} className="list-disc pl-5 space-y-1 text-sm text-text leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderizarInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\d+\.\s+/.test(recorte)) {
      const items: string[] = [];
      while (i < lineas.length && /^\s*\d+\.\s+/.test(lineas[i])) {
        items.push(lineas[i].replace(/^\s*\d+\.\s+/, ''));
        i++;
      }
      bloques.push(
        <ol key={`ol-${i}`} className="list-decimal pl-5 space-y-1 text-sm text-text leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>{renderizarInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    bloques.push(
      <p key={`p-${i}`} className="text-sm font-normal text-text leading-relaxed break-words">
        {renderizarInline(linea)}
      </p>,
    );
    i++;
  }

  return <div className="space-y-1.5">{bloques}</div>;
}
