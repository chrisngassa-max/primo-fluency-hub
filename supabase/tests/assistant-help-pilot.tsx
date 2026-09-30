import React from 'react';
import {createRoot} from 'react-dom/client';
import AssistantHelpEditor from '../../src/components/formateur/AssistantHelpEditor';
import '../../src/index.css';
createRoot(document.getElementById('root')!).render(<main className="mx-auto max-w-2xl p-3"><h1 className="mb-4 text-lg">Pilote local — données fictives</h1><AssistantHelpEditor exercise={{id:'local-exercise',contenu:{items:[{id:'q1'}]}}}/></main>);
