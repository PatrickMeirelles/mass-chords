// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Sheet } from '../../../shared/sheets';
import { loadRecent, orderForPicker, pushRecent, rememberRecent } from './picker-logic';
import { SheetPickerList } from './SheetPicker';

afterEach(cleanup);

const sheet = (id: string, title: string, tags: string[] = []): Sheet => ({
  id,
  title,
  tags,
  fileVersion: 1,
  sizeBytes: 1,
  createdAt: '',
  updatedAt: '',
});

const SHEETS = [
  sheet('1', 'Ação de Graças', ['final']),
  sheet('2', 'Cordeiro de Deus', ['cordeiro de deus']),
  sheet('3', 'Noite Feliz', ['natal', 'comunhão']),
  sheet('4', 'Ó Vinde, Adoremos', ['natal', 'entrada']),
];

const titles = (list: HTMLElement) => within(list).getAllByRole('button').map((b) => b.querySelector('.picker__title')!.textContent);

describe('SheetPickerList', () => {
  it('lists everything alphabetically, recent first', () => {
    render(<SheetPickerList sheets={SHEETS} recentIds={['4']} onPick={() => {}} />);
    expect(titles(screen.getByRole('list', { name: 'Usadas recentemente' }))).toEqual(['Ó Vinde, Adoremos']);
    expect(titles(screen.getByRole('list', { name: 'Cifras' }))).toEqual(['Ação de Graças', 'Cordeiro de Deus', 'Noite Feliz']);
  });

  it('filters accent-insensitively by title and tag text, hiding recents', () => {
    render(<SheetPickerList sheets={SHEETS} recentIds={['4']} onPick={() => {}} />);
    fireEvent.change(screen.getByRole('searchbox', { name: 'Buscar cifra' }), { target: { value: 'acao' } });
    expect(screen.queryByRole('list', { name: 'Usadas recentemente' })).toBeNull();
    expect(titles(screen.getByRole('list', { name: 'Cifras' }))).toEqual(['Ação de Graças']);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'COMUNHAO' } });
    expect(titles(screen.getByRole('list', { name: 'Cifras' }))).toEqual(['Noite Feliz']);

    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'xyz' } });
    expect(screen.getByText('Nenhuma cifra encontrada.')).toBeTruthy();
  });

  it('filters by tag chip, most used tag first, and toggles off', () => {
    render(<SheetPickerList sheets={SHEETS} recentIds={[]} onPick={() => {}} />);
    const chips = within(screen.getByRole('group', { name: 'Filtrar por tag' })).getAllByRole('button');
    expect(chips[0]!.textContent).toBe('natal');

    fireEvent.click(chips[0]!);
    expect(titles(screen.getByRole('list', { name: 'Cifras' }))).toEqual(['Noite Feliz', 'Ó Vinde, Adoremos']);
    fireEvent.click(chips[0]!);
    expect(within(screen.getByRole('list', { name: 'Cifras' })).getAllByRole('button')).toHaveLength(4);
  });

  it('calls onPick with the sheet', () => {
    const onPick = vi.fn();
    render(<SheetPickerList sheets={SHEETS} recentIds={[]} onPick={onPick} />);
    fireEvent.click(screen.getByText('Noite Feliz'));
    expect(onPick).toHaveBeenCalledWith(SHEETS[2]);
  });

  it('explains an empty library', () => {
    render(<SheetPickerList sheets={[]} recentIds={[]} onPick={() => {}} />);
    expect(screen.getByText(/biblioteca está vazia/)).toBeTruthy();
  });
});

describe('recent sheets', () => {
  it('keeps most recent first, unique and capped', () => {
    expect(pushRecent(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c']);
    expect(pushRecent(['a', 'b'], 'x', 2)).toEqual(['x', 'a']);
  });

  it('persists to storage and survives garbage', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    rememberRecent('a', storage);
    rememberRecent('b', storage);
    expect(loadRecent(storage)).toEqual(['b', 'a']);
    store.set('mass-chords:recent-sheets', '{oops');
    expect(loadRecent(storage)).toEqual([]);
  });

  it('ignores recent ids that no longer exist', () => {
    expect(orderForPicker(SHEETS, ['gone', '2']).recent.map((s) => s.id)).toEqual(['2']);
  });
});
