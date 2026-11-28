// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ABOUT } from '../../../shared/about';
import { pixPayload } from '../../../shared/pix';
import { REMEMBERED_USER_KEY } from '../../lib/session';
import { AboutPage } from '../../routes/AboutPage';

const renderAbout = () => render(<RouterProvider router={createMemoryRouter([{ path: '/sobre', element: <AboutPage /> }], { initialEntries: ['/sobre'] })} />);

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('AboutPage', () => {
  it('shows who made it, the links and the Pix card', () => {
    renderAbout();
    expect(screen.getByRole('heading', { name: 'Conheça o Cecília' })).toBeTruthy();
    expect(screen.getByText(`Feito por ${ABOUT.author}`)).toBeTruthy();
    for (const paragraph of ABOUT.story) expect(screen.getByText(paragraph)).toBeTruthy();
    expect(screen.getByText(ABOUT.intro)).toBeTruthy();
    expect(screen.getByText(ABOUT.prayer)).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Email' }).getAttribute('target')).toBeNull(); // mailto opens the mail app in place
    for (const l of ABOUT.links) expect(screen.getByRole('link', { name: l.label }).getAttribute('href')).toBe(l.url);
    expect(screen.getByText(ABOUT.pix.key)).toBeTruthy();
    expect(screen.getByRole('img', { name: 'QR code do Pix' })).toBeTruthy();
    expect(screen.getByText(/reze por nós/)).toBeTruthy();
  });

  it('copies the Pix key and the copia-e-cola code', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } });
    renderAbout();
    fireEvent.click(screen.getByRole('button', { name: /Copiar chave Pix/ }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(ABOUT.pix.key));
    expect(await screen.findByText('Chave Pix copiada')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Copiar Pix copia e cola' }));
    await waitFor(() =>
      expect(writeText).toHaveBeenLastCalledWith(
        pixPayload({ key: ABOUT.pix.key, name: ABOUT.pix.receiverName, city: ABOUT.pix.city, description: ABOUT.pix.description }),
      ),
    );
  });

  it('goes back to Ajustes when signed in, to the landing otherwise', () => {
    renderAbout();
    expect(document.querySelector('.about__back')!.getAttribute('href')).toBe('/');
    cleanup();
    localStorage.setItem(REMEMBERED_USER_KEY, JSON.stringify({ id: 'u1', displayName: 'Ana' }));
    renderAbout();
    expect(screen.getByRole('link', { name: /Voltar aos ajustes/ }).getAttribute('href')).toBe('/ajustes');
  });
});
