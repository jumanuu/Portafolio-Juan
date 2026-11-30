import Header from "../components/Header";
import About from "../components/About";
import Experience from "../components/Experience";
import Skills from "../components/Skills";
import Education from "../components/Education";
import FeedbackForm from "../components/FeedbackForm";
import Footer from "../components/Footer";

const Home = () => {
  return (
    <>
      <Header />
      
      <main className="app">
        <About />
        <Experience />
        <Skills />
        <Education />
        <FeedbackForm /> 
      </main>
      
      <Footer />
    </>
  );
};

export default Home;