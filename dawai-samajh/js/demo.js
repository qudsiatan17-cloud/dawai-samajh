/* demo.js: an invented prescription, in the same shape that Gemini returns.
 * It matches assets/sample-prescription.png. It is for showing the app only and is not medical advice. */
window.Demo = {
  image: 'assets/sample-prescription.png',
  medicines: [
    { line: 'Tab. Paracetamol 500mg  1+1+1  after food  3 days', name: 'Paracetamol', strength: '500 mg', form: 'tablet', morning: 1, afternoon: 1, night: 1, meal: 'after', days: 3, unclear: false, color: '#ffffff' },
    { line: 'Cap. Omeprazole 20mg  1+0+0  before food  14 days', name: 'Omeprazole', strength: '20 mg', form: 'capsule', morning: 1, afternoon: 0, night: 0, meal: 'before', days: 14, unclear: false, color: '#e58fa5' },
    { line: 'Tab. Cetirizine 10mg  0+0+1  5 days', name: 'Cetirizine', strength: '10 mg', form: 'tablet', morning: 0, afternoon: 0, night: 1, meal: null, days: 5, unclear: false, color: '#f3d46b' },
    { line: 'Syp. (?)  2 tsp', name: null, strength: null, form: 'syrup', morning: null, afternoon: null, night: null, meal: null, days: null, unclear: true }
  ]
};
