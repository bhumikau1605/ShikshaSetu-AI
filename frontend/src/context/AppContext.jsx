import { createContext, useContext, useCallback, useState } from 'react';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [selectedDocument, setSelectedDocument] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [learnerId, setLearnerId] = useState('default');

  // Lesson state (persisted across navigation)
  const [lesson, setLesson] = useState(null);
  const [lessonConfig, setLessonConfig] = useState({
    language: 'en',
    level: 'beginner',
    preference: 'text',
    topic: '',
  });

  // Quiz state (persisted across navigation)
  const [quiz, setQuiz] = useState(null);
  const [quizResult, setQuizResult] = useState(null);
  const [quizSelectedAnswers, setQuizSelectedAnswers] = useState({});
  const [quizConfig, setQuizConfig] = useState({
    language: 'en',
    level: 'beginner',
    questionCount: 5,
    topic: '',
  });

  // Adaptive state
  const [adaptiveData, setAdaptiveData] = useState(null);
  const [conceptAnalyses, setConceptAnalyses] = useState([]);
  const [relearnMaterial, setRelearnMaterial] = useState(null);
  const [targetedQuiz, setTargetedQuiz] = useState(null);
  const [targetedResult, setTargetedResult] = useState(null);
  const [targetedSelected, setTargetedSelected] = useState({});
  const [improvement, setImprovement] = useState(null);

  const clearQuiz = useCallback(() => {
    setQuiz(null);
    setQuizResult(null);
    setQuizSelectedAnswers({});
  }, []);

  const clearLesson = useCallback(() => {
    setLesson(null);
  }, []);

  const clearAdaptive = useCallback(() => {
    setAdaptiveData(null);
    setConceptAnalyses([]);
    setRelearnMaterial(null);
    setTargetedQuiz(null);
    setTargetedResult(null);
    setTargetedSelected({});
    setImprovement(null);
  }, []);

  const value = {
    // Document/session
    selectedDocument,
    setSelectedDocument,
    sessionId,
    setSessionId,
    learnerId,
    setLearnerId,
    // Lesson
    lesson,
    setLesson,
    lessonConfig,
    setLessonConfig,
    clearLesson,
    // Quiz
    quiz,
    setQuiz,
    quizResult,
    setQuizResult,
    quizSelectedAnswers,
    setQuizSelectedAnswers,
    quizConfig,
    setQuizConfig,
    clearQuiz,
    // Adaptive
    adaptiveData,
    setAdaptiveData,
    conceptAnalyses,
    setConceptAnalyses,
    relearnMaterial,
    setRelearnMaterial,
    targetedQuiz,
    setTargetedQuiz,
    targetedResult,
    setTargetedResult,
    targetedSelected,
    setTargetedSelected,
    improvement,
    setImprovement,
    clearAdaptive,
  };

  return (
    <AppContext.Provider value={value}>
      {children}
    </AppContext.Provider>
  );
}

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return ctx;
};
