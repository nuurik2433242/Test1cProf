// Простая утилита для перемешивания массива (Fisher–Yates)
function shuffle(array) {
  const arr = array.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Подготовка структуры вопросов с вариантами ответов.
// Здесь же отфильтровываем "битые" вопросы (без вариантов или без правильного ответа)
// и ограничиваем один тест 30 случайными вопросами.
function prepareQuizData(rawQuestions) {
  // Берём только вопросы с вариантами ответов и правильным индексом
  const valid = rawQuestions.filter(
    (q) => Array.isArray(q.options) && q.options.length >= 2 &&
      typeof q.correctIndex === "number" &&
      q.correctIndex >= 0 &&
      q.correctIndex < q.options.length
  );

  // Всегда берём все валидные вопросы и перемешиваем
  const pool = shuffle(valid);

  return pool.map((q) => {
    const indexedOptions = q.options.map((text, index) => ({
      text,
      originalIndex: index
    }));
    const shuffled = shuffle(indexedOptions);
    return {
      id: q.id,
      text: q.text,
      optionsShuffled: shuffled,
      correctOriginalIndex: q.correctOriginalIndex
    };
  });
}

const quizContainer = document.getElementById("quiz-container");
const resultsContainer = document.getElementById("results-container");

if (!Array.isArray(window.QUESTIONS) || window.QUESTIONS.length === 0) {
  quizContainer.innerHTML =
    '<div class="quiz__loader">Нет вопросов. Заполните файл <code>questions.js</code>.</div>';
} else {
  const quizData = prepareQuizData(window.QUESTIONS);
  let currentIndex = 0;
  const answers = new Map(); // key: question id, value: selected originalIndex

  function render() {
    const total = quizData.length;
    const current = quizData[currentIndex];
    const answeredCount = answers.size;

    const selectedOriginalIndex = answers.get(current.id);

    quizContainer.innerHTML = "";
    quizContainer.classList.remove("quiz--loading");

    const header = document.createElement("div");
    header.className = "quiz__header";
    header.innerHTML = `
      <div class="quiz__counter">
        Вопрос ${currentIndex + 1} из ${total}
      </div>
      <div class="quiz__progress-bar">
        <div class="quiz__progress" style="width: ${
          (answeredCount / total) * 100
        }%"></div>
      </div>
    `;

    const card = document.createElement("article");
    card.className = "question-card";
    card.innerHTML = `
      <div class="question-card__meta">
        <span class="pill">${
          answeredCount === total
            ? "Все вопросы отвечены"
            : `Отвечено: ${answeredCount}/${total}`
        }</span>
      </div>
      <h2 class="question-card__title">${current.text}</h2>
      <div class="answers"></div>
      <div class="quiz__actions">
        <div class="quiz__actions-left">
          <button class="btn" data-action="prev" ${
            currentIndex === 0 ? "disabled" : ""
          }>Назад</button>
        </div>
        <div class="quiz__actions-right">
          <button class="btn btn--primary" data-action="${
            currentIndex === total - 1 ? "finish" : "next"
          }" ${currentIndex === total - 1 && typeof selectedOriginalIndex !== "number" ? "disabled" : ""}>
            ${currentIndex === total - 1 ? "Завершить тест" : "Далее"}
          </button>
        </div>
      </div>
    `;

    const answersContainer = card.querySelector(".answers");

    current.optionsShuffled.forEach((opt, idx) => {
      const optionId = `q-${current.id}-opt-${idx}`;
      const isSelected = selectedOriginalIndex === opt.originalIndex;

      const wrapper = document.createElement("label");
      wrapper.className =
        "answer-option" + (isSelected ? " answer-option--selected" : "");
      wrapper.innerHTML = `
        <input
          type="radio"
          name="question-${current.id}"
          id="${optionId}"
          value="${opt.originalIndex}"
          ${isSelected ? "checked" : ""}
        />
        <div class="answer-option__body">
          <div class="answer-option__indicator">
            <div class="answer-option__indicator-dot"></div>
          </div>
          <div class="answer-option__label">${opt.text}</div>
        </div>
      `;

      answersContainer.appendChild(wrapper);
    });

    quizContainer.appendChild(header);
    quizContainer.appendChild(card);

    const primaryBtn = card.querySelector(".btn.btn--primary");
    if (typeof selectedOriginalIndex === "number") {
      primaryBtn.disabled = false;
    }

    card.addEventListener("change", (e) => {
      const target = e.target;
      if (target && target.name === `question-${current.id}`) {
        const value = Number(target.value);
        answers.set(current.id, value);

        card
          .querySelectorAll(".answer-option")
          .forEach((el) => el.classList.remove("answer-option--selected"));
        const label = target.closest(".answer-option");
        if (label) {
          label.classList.add("answer-option--selected");
        }

        primaryBtn.disabled = false;

        const newProgress = quizContainer.querySelector(".quiz__progress");
        if (newProgress) {
          newProgress.style.width = `${(answers.size / quizData.length) * 100}%`;
        }
      }
    });

    quizContainer.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.getAttribute("data-action");

      if (action === "prev" && currentIndex > 0 && typeof answers.get(quizData[currentIndex].id) === "number") {
        currentIndex -= 1;
        render();
      } else if (action === "next" && currentIndex < total - 1 && typeof answers.get(quizData[currentIndex].id) === "number") {
        currentIndex += 1;
        render();
      } else if (action === "finish" && typeof answers.get(quizData[currentIndex].id) === "number") {
        showResults();
      }
    });
  }

  function showResults() {
    const total = quizData.length;
    let correct = 0;

    const items = quizData.map((q) => {
      const correctAnswerText = q.optionsShuffled.find(
        (o) => o.originalIndex === q.correctOriginalIndex
      )?.text;

      const userOriginalIndex = answers.get(q.id);
      const userAnswerText =
        typeof userOriginalIndex === "number"
          ? q.optionsShuffled.find(
              (o) => o.originalIndex === userOriginalIndex
            )?.text
          : null;

      const isCorrect =
        typeof userOriginalIndex === "number" &&
        userOriginalIndex === q.correctOriginalIndex;

      if (isCorrect) correct += 1;

      return {
        question: q.text,
        correctAnswerText,
        userAnswerText,
        isCorrect
      };
    });

    const wrongCount = total - correct;

    resultsContainer.classList.remove("results--hidden");

    resultsContainer.innerHTML = `
      <div class="results__header">
        <h2 class="results__title">Результаты</h2>
        <div class="results__summary">
          <span class="pill pill--good">Верно: ${correct}</span>
          <span class="pill pill--bad">Неверно: ${wrongCount}</span>
          <span class="pill">Всего: ${total}</span>
        </div>
      </div>
      <ul class="results__list"></ul>
      <div class="results__actions">
        <button class="btn" id="restart-btn">Пройти ещё раз</button>
      </div>
    `;

    const list = resultsContainer.querySelector(".results__list");

    items.forEach((item, index) => {
      const li = document.createElement("li");
      li.className =
        "results-item" + (item.isCorrect ? "" : " results-item--wrong");
      li.innerHTML = `
        <div class="results-item__question">
          ${index + 1}. ${item.question}
        </div>
        <div class="results-item__answers">
          <span><strong>Ваш ответ:</strong> ${
            item.userAnswerText || "<em>нет ответа</em>"
          }</span>
          <span><strong>Правильный ответ:</strong> ${
            item.correctAnswerText || "-"
          }</span>
        </div>
      `;
      list.appendChild(li);
    });

    const restartBtn = document.getElementById("restart-btn");
    restartBtn.addEventListener("click", () => {
      answers.clear();
      currentIndex = 0;

      for (let i = quizData.length - 1; i >= 0; i--) {
        const q = quizData[i];
        const indexedOptions = q.optionsShuffled.map((o) => ({
          text: o.text,
          originalIndex: o.originalIndex
        }));
        q.optionsShuffled = shuffle(indexedOptions);
      }

      resultsContainer.classList.add("results--hidden");
      render();
    });
  }

  // Первый рендер
  render();
}