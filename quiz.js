(() => {
  const root = document.getElementById('turbe-quiz');
  const content = root.querySelector('#tq-content');
  const questions = [
    {topic:'Oltre la pizza', text:'La Turbe Card serve solo per mangiare fuori.', answer:false, explanation:'Falso! Nel circuito trovi anche librerie, sport, musica, negozi e professionisti. La pizza è soltanto l’inizio.'},
    {topic:'Sempre con te', text:'Puoi tenere la Turbe Card nel wallet del telefono.', answer:true, explanation:'Vero! La card può stare nel wallet del cellulare, pronta da mostrare quando utilizzi una convenzione.'},
    {topic:'Fuori dai confini', text:'La Turbe Card si usa soltanto a Ravenna.', answer:false, explanation:'Falso! Ci sono attività convenzionate anche a Forlì, Cesena e in altre città. Puoi esplorare il circuito filtrando per località.'},
    {topic:'Quanto costa?', text:'La Turbe Card è gratuita.', answer:true, explanation:'Esatto! La Turbe Card è gratuita e dà accesso alle convenzioni delle attività aderenti.'},
    {topic:'Dentro la community', text:'La card offre soltanto sconti nei negozi: niente vantaggi agli eventi Turbe.', answer:false, explanation:'Falso! La Turbe Card è la tessera associativa: oltre alle convenzioni, il sito indica benefici durante gli eventi di Turbe Giovanili.'}
  ];
  let state = {answers:[], phase:'question'};
  const score = () => state.answers.filter((value, index) => value === questions[index].answer).length;
  function render() {
    if (state.phase === 'result') {
      const points = score();
      const title = points === 5 ? 'Turbato professionista!' : points >= 3 ? 'Hai l’occhio turbato!' : 'La curiosità è il primo passo.';
      content.innerHTML = `<div class="tq-play tq-result"><div class="tq-topic">Il tuo risultato</div><div class="tq-score">${points}<span aria-label="su 5">/5</span></div><h3>${title}</h3><p>Adesso passa dalle risposte ai posti: scopri dove usare la Turbe Card nella tua città.</p><div class="tq-result-links"><a class="tq-cta cursor-interaction" href="index.html#card">Scopri le convenzioni</a></div><button class="tq-retry cursor-interaction" data-action="retry" type="button">Rigioca</button></div>`;
      return;
    }
    const answered = state.phase === 'feedback';
    const index = answered ? state.answers.length - 1 : state.answers.length;
    const q = questions[index];
    const chosen = state.answers[index];
    const correct = chosen === q.answer;
    const track = questions.map((_,i) => `<span class="${i < state.answers.length ? 'tq-done' : i === index ? 'tq-current' : ''}"></span>`).join('');
    content.innerHTML = `<div class="tq-play"><div class="tq-meta"><span>DOMANDA ${index+1} / ${questions.length}</span><span>${score()} ${score()===1?'punto':'punti'}</span></div><div class="tq-track" role="progressbar" aria-label="Domande completate" aria-valuenow="${state.answers.length}" aria-valuemin="0" aria-valuemax="5">${track}</div><div class="tq-topic">${q.topic}</div><p class="tq-question">${q.text}</p><div class="tq-actions"><button class="tq-yes cursor-interaction ${answered && chosen === true ? 'tq-chosen' : ''}" data-action="true" type="button" ${answered?'disabled':''}>Vero ${answered && chosen === true?'✓':''}</button><button class="tq-no cursor-interaction ${answered && chosen === false ? 'tq-chosen' : ''}" data-action="false" type="button" ${answered?'disabled':''}>Falso ${answered && chosen === false?'✓':''}</button></div>${answered ? `<div class="tq-feedback"><h3>${correct?'Esatto, ci sei!':'Colpo di Turbe: scopri la risposta!'}</h3><p>${q.explanation}</p><button class="tq-next cursor-interaction" data-action="next" type="button">${index === questions.length-1?'Scopri il tuo risultato':'Prossima domanda'} →</button></div>` : ''}</div>`;
  }
  root.addEventListener('click', event => {
    const button = event.target.closest('button[data-action]');
    if (!button || !root.contains(button) || button.disabled) return;
    const action = button.dataset.action;
    if ((action === 'true' || action === 'false') && state.phase === 'question') {
      state.answers.push(action === 'true');
      state.phase = 'feedback';
    } else if (action === 'next' && state.phase === 'feedback') {
      state.phase = state.answers.length === questions.length ? 'result' : 'question';
    } else if (action === 'retry') {
      state = {answers:[],phase:'question'};
    } else return;
    render();
  });
  render();

})();
