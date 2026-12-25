import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './sections/Hero/Hero'
import { Projects } from './sections/Projects/Projects'

export function App() {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <Projects />
      </main>
      <Footer />
    </>
  )
}
