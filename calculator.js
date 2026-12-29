/* Scientific calculator. Uses a small expression parser without eval or Function. */

(() => {
  'use strict';

  class CalcError extends Error {}

  // Convert the expression into tokens
  function tokenize(source) {
    const tokens = [];
    let i = 0;

    while (i < source.length) {
      const rest = source.slice(i);

      if (/^\s/.test(rest)) {
        i++;
        continue;
      }

      const number = rest.match(
        /^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i
      );

      if (number) {
        tokens.push({
          type: 'number',
          value: Number(number[0])
        });

        i += number[0].length;
        continue;
      }

      const name = rest.match(
        /^(?:asin|acos|atan|sqrt|sin|cos|tan|exp|log|ln|abs|ans|pi|e)/i
      );

      if (name) {
        tokens.push({
          type: 'name',
          value: name[0].toLowerCase()
        });

        i += name[0].length;
        continue;
      }

      if ('+-*/^()!%'.includes(source[i])) {
        tokens.push({
          type: source[i++]
        });

        continue;
      }

      throw new CalcError('Unknown character');
    }

    tokens.push({
      type: 'end'
    });

    return tokens;
  }

  // Scientific calculation engine
  function evaluate(source, angle, answer) {
    const tokens = tokenize(source);
    let pos = 0;

    const peek = () => tokens[pos].type;

    const take = type => {
      if (peek() !== type) {
        throw new CalcError('Incomplete expression');
      }

      return tokens[pos++];
    };

    const finite = n => {
      if (!Number.isFinite(n)) {
        throw new CalcError(
          'Result is undefined or out of range'
        );
      }

      return n;
    };

    // Degree and radian conversion
    const toRad = n =>
      angle === 'DEG' ? n * Math.PI / 180 : n;

    const fromRad = n =>
      angle === 'DEG' ? n * 180 / Math.PI : n;

    const quarterTurn =
      angle === 'DEG' ? 90 : Math.PI / 2;

    // Handle exact trigonometric values
    const trig = (n, values, fn) => {
      const turns = n / quarterTurn;

      return Number.isInteger(turns)
        ? values[((turns % 4) + 4) % 4]
        : fn(toRad(n));
    };

    // Scientific functions
    const functions = {
      sin: n => trig(n, [0, 1, 0, -1], Math.sin),

      cos: n => trig(n, [1, 0, -1, 0], Math.cos),

      tan: n => {
        const turns = n / quarterTurn;

        if (
          Number.isInteger(turns) &&
          Math.abs(turns % 2) === 1
        ) {
          throw new CalcError(
            'Tangent is undefined here'
          );
        }

        return Math.tan(toRad(n));
      },

      asin: n => fromRad(Math.asin(n)),

      acos: n => fromRad(Math.acos(n)),

      atan: n => fromRad(Math.atan(n)),

      sqrt: Math.sqrt,

      ln: Math.log,

      log: Math.log10,

      exp: Math.exp,

      abs: Math.abs
    };

    // Numbers, constants, functions and parentheses
    function primary() {
      if (peek() === 'number') {
        return finite(take('number').value);
      }

      if (peek() === '(') {
        take('(');

        const n = sum();

        take(')');

        return n;
      }

      if (peek() === 'name') {
        const name = take('name').value;

        if (name === 'pi') return Math.PI;
        if (name === 'e') return Math.E;
        if (name === 'ans') return answer;

        if (
          !Object.prototype.hasOwnProperty.call(
            functions,
            name
          )
        ) {
          throw new CalcError('Unknown function');
        }

        take('(');

        const n = sum();

        take(')');

        return finite(functions[name](n));
      }

      throw new CalcError('Incomplete expression');
    }

    // Factorial and percentage
    function postfix() {
      let n = primary();

      while (peek() === '!' || peek() === '%') {
        if (peek() === '%') {
          take('%');

          n /= 100;

        } else {
          take('!');

          if (
            !Number.isInteger(n) ||
            n < 0 ||
            n > 170
          ) {
            throw new CalcError(
              'Factorial needs an integer from 0 to 170'
            );
          }

          let f = 1;

          for (let i = 2; i <= n; i++) {
            f *= i;
          }

          n = f;
        }
      }

      return finite(n);
    }

    // Exponentiation
    function power() {
      const n = postfix();

      if (peek() === '^') {
        take('^');

        return finite(Math.pow(n, unary()));
      }

      return n;
    }

    // Positive and negative values
    function unary() {
      if (peek() === '+') {
        take('+');

        return unary();
      }

      if (peek() === '-') {
        take('-');

        return -unary();
      }

      return power();
    }

    // Multiplication and division
    function product() {
      let n = unary();

      while (
        ['*', '/', '(', 'name', 'number'].includes(peek())
      ) {
        if (peek() === '/') {
          take('/');

          const d = unary();

          if (d === 0) {
            throw new CalcError(
              'Cannot divide by zero'
            );
          }

          n = finite(n / d);

        } else {
          if (peek() === '*') {
            take('*');
          }

          n = finite(n * unary());
        }
      }

      return n;
    }

    // Addition and subtraction
    function sum() {
      let n = product();

      while (peek() === '+' || peek() === '-') {
        const op = tokens[pos++].type;

        const rhs = product();

        n = finite(
          op === '+' ? n + rhs : n - rhs
        );
      }

      return n;
    }

    const result = sum();

    take('end');

    return finite(result);
  }

  // HTML elements
  const expressionEl =
    document.getElementById('expression');

  const resultEl =
    document.getElementById('result');

  const angleToggle =
    document.getElementById('angle-toggle');

  const modeBadge =
    document.getElementById('mode-badge');

  const historyPanel =
    document.getElementById('history-panel');

  const historyList =
    document.getElementById('history-list');

  const historyToggle =
    document.querySelector('[data-action="history"]');

  // Calculator state
  let expression = '';
  let answer = 0;
  let angle = 'DEG';
  let completed = false;
  let lastExpression = '';

  let history = [];

  // Load saved calculation history
  try {
    const saved = JSON.parse(
      localStorage.getItem(
        'scientific-calculator-history'
      ) || '[]'
    );

    if (Array.isArray(saved)) {
      history = saved.filter(item =>
        item &&
        typeof item.expression === 'string' &&
        Number.isFinite(item.result)
      ).slice(0, 20);
    }

  } catch (_) {
    // Storage may be unavailable for local files
  }

  // Save calculation history
  function saveHistory() {
    try {
      localStorage.setItem(
        'scientific-calculator-history',
        JSON.stringify(history)
      );

    } catch (_) {
      // Storage is optional
    }
  }

  // Format numbers for display
  function formatNumber(n) {
    if (n === 0) return '0';

    return String(
      Number(n.toPrecision(14))
    );
  }

  // Convert operators into mathematical symbols
  function pretty(s) {
    return s
      .replace(/asin\(/g, 'sin⁻¹(')
      .replace(/acos\(/g, 'cos⁻¹(')
      .replace(/atan\(/g, 'tan⁻¹(')
      .replace(/sqrt\(/g, '√(')
      .replace(/pi/g, 'π')
      .replace(/ans/g, 'Ans')
      .replace(/\*/g, '×')
      .replace(/\//g, '÷')
      .replace(/-/g, '−');
  }

  // Automatically close open parentheses
  function closeParentheses(s) {
    let depth = 0;

    for (const c of s) {
      if (c === '(') {
        depth++;
      }

      if (c === ')' && --depth < 0) {
        return s;
      }
    }

    return s + ')'.repeat(depth);
  }

  // Update calculator display
  function render() {
    expressionEl.textContent = completed
      ? pretty(lastExpression) + ' ='
      : pretty(expression || '0');

    resultEl.classList.remove('error');

    if (!expression) {
      resultEl.textContent = '0';

    } else {
      try {
        const value = evaluate(
          completed
            ? expression
            : closeParentheses(expression),
          angle,
          answer
        );

        resultEl.textContent =
          formatNumber(value);

      } catch (_) {
        resultEl.textContent = '…';
      }
    }

    expressionEl.scrollLeft =
      expressionEl.scrollWidth;

    resultEl.scrollLeft =
      resultEl.scrollWidth;

    angleToggle.textContent = angle;

    modeBadge.textContent = angle;

    angleToggle.setAttribute(
      'aria-label',
      'Angle mode ' + angle +
      '. Switch to ' +
      (angle === 'DEG' ? 'radians' : 'degrees')
    );
  }

  // Display previous calculations
  function renderHistory() {
    historyList.replaceChildren();

    if (!history.length) {
      const p = document.createElement('p');

      p.className = 'empty-history';

      p.textContent = 'No calculations yet.';

      historyList.append(p);

      return;
    }

    history.forEach(item => {
      const button =
        document.createElement('button');

      button.type = 'button';

      button.className = 'history-entry';

      const label =
        document.createElement('small');

      label.textContent =
        pretty(item.expression) + ' =';

      button.append(
        label,
        document.createTextNode(
          formatNumber(item.result)
        )
      );

      // Reuse a previous result
      button.addEventListener('click', () => {
        expression = String(item.result);

        answer = item.result;

        completed = false;

        historyPanel.hidden = true;

        historyToggle.setAttribute(
          'aria-expanded',
          'false'
        );

        render();
      });

      historyList.append(button);
    });
  }

  // Add a number or function
  function append(value) {
    if (completed) {
      if (!/^[+\-*/^!%]/.test(value)) {
        expression = '';
      }

      completed = false;
    }

    if (expression.length + value.length > 256) {
      return;
    }

    expression += value;

    render();
  }

  // Calculate the result
  function calculate() {
    if (!expression || completed) {
      return;
    }

    const full = closeParentheses(expression);

    try {
      const value = evaluate(
        full,
        angle,
        answer
      );

      lastExpression = full;

      expression = String(value);

      answer = value;

      completed = true;

      // Store the calculation
      history.unshift({
        expression: full,
        result: value
      });

      history = history.slice(0, 20);

      saveHistory();

      renderHistory();

      render();

    } catch (error) {
      expressionEl.textContent =
        pretty(expression);

      resultEl.textContent =
        error instanceof CalcError
          ? error.message
          : 'Invalid expression';

      resultEl.classList.add('error');
    }
  }

  // Special calculator buttons
  function action(name) {
    switch (name) {

      // Clear everything on the display
      case 'clear':
        expression = '';

        completed = false;

        render();

        break;

      // Delete the last character
      case 'delete':
        completed = false;

        if (
          /(?:asin|acos|atan|sqrt|sin|cos|tan|exp|log|ln|abs)\($/.test(
            expression
          )
        ) {
          expression = expression.replace(
            /(?:asin|acos|atan|sqrt|sin|cos|tan|exp|log|ln|abs)\($/,
            ''
          );

        } else if (
          /(?:ans|pi)$/.test(expression)
        ) {
          expression = expression.replace(
            /(?:ans|pi)$/,
            ''
          );

        } else {
          expression = expression.slice(0, -1);
        }

        render();

        break;

      // Calculate
      case 'calculate':
        calculate();

        break;

      // Change positive or negative sign
      case 'sign':
        completed = false;

        if (!expression) {
          expression = '-';

        } else if (
          expression.startsWith('-(') &&
          expression.endsWith(')')
        ) {
          expression = expression.slice(2, -1);

        } else {
          expression = '-(' + expression + ')';
        }

        render();

        break;

      // Switch degrees and radians
      case 'angle':
        angle = angle === 'DEG'
          ? 'RAD'
          : 'DEG';

        completed = false;

        render();

        break;

      // Show or hide history
      case 'history':
        historyPanel.hidden =
          !historyPanel.hidden;

        historyToggle.setAttribute(
          'aria-expanded',
          String(!historyPanel.hidden)
        );

        renderHistory();

        break;

      // Clear saved history
      case 'clear-history':
        history = [];

        saveHistory();

        renderHistory();

        break;
    }
  }

  // Handle calculator button clicks
  document.querySelector('.calculator')
    .addEventListener('click', event => {

      const button =
        event.target.closest('button');

      if (!button) return;

      if (button.dataset.value !== undefined) {
        append(button.dataset.value);

      } else if (button.dataset.action) {
        action(button.dataset.action);
      }

      if (
        event.detail > 0 &&
        typeof button.blur === 'function'
      ) {
        button.blur();
      }
    });

  // Keyboard support
  document.addEventListener('keydown', event => {

    if (
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }

    if (
      event.target instanceof HTMLButtonElement &&
      (event.key === 'Enter' || event.key === ' ')
    ) {
      return;
    }

    // Enter or = calculates the result
    if (event.key === 'Enter' || event.key === '=') {
      event.preventDefault();

      calculate();

    // Escape clears the display
    } else if (event.key === 'Escape') {
      event.preventDefault();

      action('clear');

    // Backspace and Delete remove characters
    } else if (
      event.key === 'Backspace' ||
      event.key === 'Delete'
    ) {
      event.preventDefault();

      action('delete');

    // Numbers, operators and scientific functions
    } else if (
      /^[0-9a-zA-Z.+\-*/^()!%]$/.test(event.key)
    ) {
      event.preventDefault();

      append(event.key.toLowerCase());
    }
  });

  // Start the calculator
  renderHistory();

  render();

})();