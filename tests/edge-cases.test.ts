import { describe, expect, it } from 'vitest';
import { App } from 'obsidian-test-mocks/obsidian';
import {
	LineClass,
	applyInsertion,
	blocksInRange,
	classifyLines,
	collectIds,
	findBlock,
	headingText,
	idInsertion,
	newBlockId,
	readableBlockId,
} from '../src/blocks';
import { resetDragSession } from '../src/drag';
import BlockDragLinksPlugin from '../src/main';
import { normalizeSettings } from '../src/settings';
import manifest from '../manifest.json';

describe('block-drag-links defensive edge cases', () => {
	it('handles UTF-8 BOM on frontmatter, headings, and block IDs', () => {
		const lines = ['\uFEFF---\r', 'title: Test\r', '---\r', '# Heading\r', 'Body text\r'];
		const cls = classifyLines(lines);
		expect(cls[0]).toBe(LineClass.Frontmatter);
		expect(cls[1]).toBe(LineClass.Frontmatter);
		expect(cls[2]).toBe(LineClass.Frontmatter);
		expect(findBlock(lines, 1, cls)).toEqual({ kind: 'frontmatter', refused: true });

		expect(headingText('\uFEFF# BOM Heading\r')).toBe('BOM Heading');
		expect(findBlock(['\uFEFF# BOM Heading\r'], 0)).toEqual({
			kind: 'heading',
			start: 0,
			end: 0,
			id: null,
			heading: 'BOM Heading',
		});
		expect(collectIds('\uFEFF^abc123\r\nParagraph ^def456')).toEqual(['abc123', 'def456']);
		expect(readableBlockId('\uFEFFCall Bob today\r', [])).toBe('call-bob-today');
	});

	it('rejects NaN, non-integer, negative, and out-of-bounds indices safely', () => {
		const lines = ['First line', 'Second line'];
		expect(findBlock(lines, Number.NaN)).toEqual({ kind: 'empty', refused: true });
		expect(findBlock(lines, 0.5)).toEqual({ kind: 'empty', refused: true });
		expect(findBlock(lines, -1)).toEqual({ kind: 'empty', refused: true });
		expect(findBlock(lines, Number.POSITIVE_INFINITY)).toEqual({ kind: 'empty', refused: true });

		expect(blocksInRange([], 0, 5)).toEqual([]);
		expect(blocksInRange(lines, Number.NaN, 1)).toEqual([]);
		expect(blocksInRange(lines, 0, Number.POSITIVE_INFINITY)).toEqual([]);

		expect(applyInsertion('hello\nworld', { line: -1, text: ' ^id' })).toBe('hello\nworld');
		expect(applyInsertion('hello\nworld', { line: Number.NaN, text: ' ^id' })).toBe('hello\nworld');
		expect(applyInsertion('hello\nworld', { line: 1.5, text: ' ^id' })).toBe('hello\nworld');

		const block = { kind: 'paragraph' as const, start: 0, end: 5, id: null, heading: null };
		expect(idInsertion(lines, block, 'abc123')).toBeNull();
		expect(idInsertion(lines, { kind: 'paragraph', start: 0, end: 0, id: null, heading: null }, '')).toBeNull();
	});

	it('produces valid 6-char block IDs even if rand returns NaN, negative, or >= 1', () => {
		const values = [Number.NaN, -0.5, 1.5, Number.POSITIVE_INFINITY, 0, 0.999999];
		let idx = 0;
		const id = newBlockId([], () => values[idx++ % values.length] ?? 0);
		expect(id).toMatch(/^[a-z0-9]{6}$/);
	});

	it('normalizes primitive and corrupted saved settings', () => {
		expect(normalizeSettings('corrupted' as never)).toEqual({ multiBlock: true, readableIds: false });
		expect(normalizeSettings(42 as never)).toEqual({ multiBlock: true, readableIds: false });
		expect(normalizeSettings(undefined)).toEqual({ multiBlock: true, readableIds: false });
	});

	it('cleans up cleanly on onunload and repeated resets', () => {
		const app = App.createConfigured__({ files: { 'notes/a.md': '# Hello' } });
		const plugin = new BlockDragLinksPlugin(app as never, manifest as never);
		expect(() => {
			resetDragSession();
			plugin.onunload();
			plugin.onunload();
		}).not.toThrow();
		expect(plugin.pro).toBeNull();
	});
});
