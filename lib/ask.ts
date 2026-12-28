// Своё окно вместо confirm(): часть браузеров и встроенных окон молча отвечает на него «нет», и кнопка будто не работает
export function ask(title: string, note = "", yes = "Удалить", bad = yes === "Удалить"): Promise<boolean> {
  return new Promise((resolve) => {
    const box = document.createElement("dialog");
    box.className = "ask";
    const add = (tag: string, text: string, to: HTMLElement = box) => {
      const el = document.createElement(tag);
      el.textContent = text;
      to.append(el);
      return el;
    };
    const head = add("h2", title);
    head.id = "ask-title";
    box.setAttribute("aria-labelledby", head.id);
    if (note) add("p", note);
    const row = add("div", "");
    let answer = false;
    const no = add("button", "Отмена", row), ok = add("button", yes, row);
    ok.className = bad ? "bad" : "yes";
    no.onclick = () => box.close();
    ok.onclick = () => { answer = true; box.close(); };
    box.onclick = (e) => { if (e.target === box) box.close(); }; // нажали мимо окна
    box.onclose = () => { box.remove(); resolve(answer); };
    document.body.append(box);
    box.showModal();
    no.focus();
  });
}
