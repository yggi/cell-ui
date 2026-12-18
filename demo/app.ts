// The ui layer's app machinery alone (decision 013), so #26's bounds are measured without the audio views' frames.
import { mount } from 'svelte';
import AppDemo from './AppDemo.svelte';
import '../src/ui/controls.css';
import '../src/ui/layout.css';

mount(AppDemo, { target: document.getElementById('demo')! });
