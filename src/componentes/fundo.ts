/** Quantas janelas estão abertas. Uma pode abrir sobre a outra. */
let abertas = 0
let descida = 0

/**
 * Prende a página atrás da janela e devolve como soltar.
 *
 * No iPhone, um arrasto que começa com a janela já no fim passa para a página de trás, e a
 * janela para de responder. No app instalado, `overflow: hidden` não impede isso
 * (https://bugs.webkit.org/show_bug.cgi?id=259568). Com a página fixa, não há o que rolar.
 */
export function prenderFundo(): () => void {
  const raiz = document.documentElement
  if (abertas++ === 0) {
    descida = window.scrollY
    raiz.style.setProperty('--descida', `${-descida}px`)
    raiz.classList.add('presa')
  }
  return () => {
    if (--abertas > 0) return
    raiz.classList.remove('presa')
    raiz.style.removeProperty('--descida')
    window.scrollTo(0, descida)
  }
}
