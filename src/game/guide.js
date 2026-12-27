// "How to play" (MD-124): the guide, a page of its own (src/guide/index.html), shown over whatever asked for it, so that the game goes on behind it and "‹ Back" returns to it.
import { openBox } from './boxui.js';

export function openGuide() {
  return openBox('How to play', ({ body, title }) => {
    title.textContent = 'How to play'; body.classList.add('guidebody');
    const page = document.createElement('iframe'); page.title = 'How to play Mostly Doomed'; page.src = new URL('../guide/index.html', import.meta.url).href;
    /* Escape is pressed inside the page: it closes the guide all the same */
    page.onload = () => { try { page.contentWindow.addEventListener('keydown', e => { if (e.key === 'Escape') body.parentElement.querySelector('.monhead button').click(); }); } catch {} };
    body.append(page);
  });
}
