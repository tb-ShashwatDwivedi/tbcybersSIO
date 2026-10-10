function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/** Plain numeric + / - captcha (answer verified server-side). */
function createSimpleMathCaptcha({ mathMin = 1, mathMax = 20 } = {}) {
  const add = Math.random() < 0.5;
  let left;
  let right;
  let answer;
  let equation;

  if (add) {
    left = randomInt(mathMin, mathMax);
    right = randomInt(mathMin, mathMax);
    answer = left + right;
    equation = `${left} + ${right}`;
  } else {
    left = randomInt(mathMin, mathMax);
    right = randomInt(mathMin, left);
    answer = left - right;
    equation = `${left} - ${right}`;
  }

  return { text: String(answer), question: `${equation} = ?` };
}

module.exports = { createSimpleMathCaptcha };
