import Overlay from './components/Overlay';
import Onboarding from './components/Onboarding';
import RecallCard from './components/RecallCard';
import Dashboard from './components/Dashboard';

function App() {
    const hash = window.location.hash;

    if (hash === '#onboarding') {
        return <Onboarding />;
    }

    if (hash === '#resurface') {
        return <RecallCard />;
    }

    if (hash === '#dashboard') {
        return <Dashboard />;
    }

    // Default: overlay
    return <Overlay />;
}

export default App;
