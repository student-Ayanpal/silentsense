import { StarterPhrase } from '../types/silentsense';

export const STARTER_PHRASES: StarterPhrase[] = [
  // Greetings & basics (10)
  { id: 'hello', text: 'Hello', category: 'greetings', priority: false },
  { id: 'thank_you', text: 'Thank you', category: 'greetings', priority: false },
  { id: 'please', text: 'Please', category: 'greetings', priority: false },
  { id: 'sorry', text: 'Sorry', category: 'greetings', priority: false },
  { id: 'yes', text: 'Yes', category: 'greetings', priority: false },
  { id: 'no', text: 'No', category: 'greetings', priority: false },
  { id: 'good_morning', text: 'Good morning', category: 'greetings', priority: false },
  { id: 'dont_understand', text: "I don't understand", category: 'greetings', priority: false },
  { id: 'please_repeat', text: 'Please repeat', category: 'greetings', priority: false },
  { id: 'wait', text: 'Wait', category: 'greetings', priority: false },

  // Everyday needs (10)
  { id: 'water', text: 'Water', category: 'everyday', priority: false },
  { id: 'food', text: 'Food', category: 'everyday', priority: false },
  { id: 'toilet', text: 'Toilet', category: 'everyday', priority: false },
  { id: 'rest', text: 'Rest', category: 'everyday', priority: false },
  { id: 'call_family', text: 'Call my family', category: 'everyday', priority: false },
  { id: 'where_is', text: 'Where is...?', category: 'everyday', priority: false },
  { id: 'i_am_fine', text: 'I am fine', category: 'everyday', priority: false },
  { id: 'i_am_tired', text: 'I am tired', category: 'everyday', priority: false },
  { id: 'home', text: 'Home', category: 'everyday', priority: false },
  { id: 'money', text: 'Money', category: 'everyday', priority: false },

  // Hospital / emergency (10)
  { id: 'need_help', text: 'I need help', category: 'hospital', priority: true },
  { id: 'have_pain', text: 'I have pain', category: 'hospital', priority: true },
  { id: 'doctor', text: 'Doctor', category: 'hospital', priority: true },
  { id: 'medicine', text: 'Medicine', category: 'hospital', priority: true },
  { id: 'emergency', text: 'Emergency', category: 'hospital', priority: true },
  { id: 'call_ambulance', text: 'Call ambulance', category: 'hospital', priority: true },
  { id: 'feel_dizzy', text: 'I feel dizzy', category: 'hospital', priority: true },
  { id: 'cant_breathe', text: "I can't breathe", category: 'hospital', priority: true },
  { id: 'allergy', text: 'Allergy', category: 'hospital', priority: true },
  { id: 'nurse', text: 'Nurse', category: 'hospital', priority: true },
];
