import React, { useMemo } from 'react';
import { Text } from 'react-native';
import { langIsRTL } from '../styles/NewStyles';

const decodeEntities = (value) => value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (match, entity) => {
        const normalized = entity.toLowerCase();
        const named = {
            amp: '&',
            lt: '<',
            gt: '>',
            quot: '"',
            apos: "'",
            nbsp: '\u00a0',
        };

        if (Object.prototype.hasOwnProperty.call(named, normalized)) {
            return named[normalized];
        }

        if (normalized.startsWith('#x')) {
            const codePoint = Number.parseInt(normalized.slice(2), 16);
            return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
        }

        if (normalized.startsWith('#')) {
            const codePoint = Number.parseInt(normalized.slice(1), 10);
            return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : match;
        }

        return match;
    }
);

const parseDescription = (value) => {
    const source = value == null ? '' : String(value);
    const tokens = source.split(/(<\/?[a-z][^>]*>)/gi);
    const parts = [];
    let boldDepth = 0;

    const appendText = (text, bold = boldDepth > 0) => {
        if (!text) return;
        parts.push({ text: decodeEntities(text), bold });
    };

    const appendLineBreak = () => {
        const last = parts[parts.length - 1];
        if (!last || !last.text.endsWith('\n')) {
            parts.push({ text: '\n', bold: false });
        }
    };

    tokens.forEach(token => {
        const tagMatch = token.match(/^<\s*(\/?)\s*([a-z][a-z0-9:-]*)\b[^>]*>$/i);

        if (!tagMatch) {
            appendText(token);
            return;
        }

        const closing = tagMatch[1] === '/';
        const tag = tagMatch[2].toLowerCase();

        if (tag === 'strong' || tag === 'b') {
            boldDepth = closing ? Math.max(0, boldDepth - 1) : boldDepth + 1;
            return;
        }

        if (tag === 'br') {
            if (!closing) appendLineBreak();
            return;
        }

        if (tag === 'p' || tag === 'div') {
            if (closing) {
                appendLineBreak();
            } else if (parts.length > 0) {
                appendLineBreak();
            }
        }
    });

    while (parts.length && parts[parts.length - 1].text === '\n') {
        parts.pop();
    }

    return parts;
};

export default function RichDescription({ value, style, numberOfLines, lang = 'fa' }) {
    const parts = useMemo(() => parseDescription(value), [value]);
    const isRTL = langIsRTL(lang);

    if (parts.length === 0) return null;

    const rootStyle = isRTL ? [style, { fontFamily: 'VazirThin' }] : style;

    return (
        <Text style={rootStyle} numberOfLines={numberOfLines}>
            {parts.map((part, index) => (
                <Text
                    key={index}
                    style={part.bold ? { fontFamily: 'VazirBold' } : undefined}
                >
                    {part.text}
                </Text>
            ))}
        </Text>
    );
}
