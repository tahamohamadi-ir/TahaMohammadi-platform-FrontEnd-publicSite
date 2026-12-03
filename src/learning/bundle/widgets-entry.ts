/**
 * Admin bundle, part 2 (Learning v2 P2-02): the lesson CSS and the widget
 * runtime for the editor preview iframe. Importing the reader registers its
 * lazy widget loaders; there is no [data-lx-lesson] root in a preview, so the
 * step reader itself stays off and every step shows.
 */
import '../../styles/tokens.css'
import '../../styles/vendor/katex.css'
import '../../styles/learning.css'
import './preview-mode'
import '../reader'
