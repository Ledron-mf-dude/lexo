# Іспанська A1: що показати носієві мови

Контент написано й вичитано моделлю. Нижче місця, де стандарт і жива мова розходяться або де рішення
спірне. Людина, яка добре знає іспанську Іспанії, має підтвердити або поправити кожне.

## Тексти для читання

Дев'ять текстів у `src/content/es/reading/`, від найлегшого до найскладнішого. Варто перечитати кожен цілком:
чи звучить він природно для Іспанії, а не як переклад.

- **un-fin-de-semana-genial:** лист у неділю ввечері весь у pretérito perfecto: *Este fin de semana **ha sido**
  genial*, *Mi madre **ha venido** a Valencia y **hemos ido** juntas al mercado*. Конкретних днів (*el sábado*)
  навмисно немає, бо з ними частіше вживають indefinido, якого на A1 ще не вчать. Чи природно так в Іспанії?
- **donde-esta-la-estacion:** наказовий спосіб для *usted* — *Siga recto*, *gire a la derecha* — у курсі A1
  окремої теми не має; у словничку подано як готові вирази. Чи не краще *Sigue recto* / *Tiene que seguir recto*?
- **una-comida-ucraniana:** написання українських страв: *el borsch*, *varéniki* (трапляються й *borscht*,
  *vareniki*). Також *todos se sientan a comer*, *comen de todo*, *¡Qué rico!* і *tiene mucho sabor*.
- **vacaciones-en-el-norte:** *pintxos* — баскське написання, яке бачать у Більбао; літературне — *pinchos*.
  Також *el casco viejo*, *van a quedarse en casa de su tía*, *el norte es más fresco y más verde*.
- **en-el-mercado:** формули ринку *¿Qué le pongo?*, *Tres euros la caja*, *Aquí tiene*, *Son seis euros con
  cincuenta* і звичай *le regala un poco de perejil*: чи так говорять продавці зараз?
- **mi-familia:** *es médica* (не *la médico*), *mi mujer* у значенні «дружина», *Los niños visitan a sus abuelos
  todos los veranos*.
- **hola-me-llamo-olena:** *Es informático* про айтішника; *Los martes y los jueves por la tarde voy a clase*.
- **un-dia-normal:** *pide el menú del día*, *juega al pádel*, *cena con su novia, Lucía, y ven una serie*.
- **Словнички:** іменник подано з артиклем (*el billete*), а слова, які в тексті стоять лише в множині, — без нього
  (*padres*, *abuelos*, *varéniki*, *pintxos*). Вирази *el menú del día*, *el casco viejo*, *el fin de semana*
  зберігаються у словник цілими фразами. Чи правильний рід у кожного іменника і чи влучний переклад?

## Тест рівня

`src/content/es/placement.json`: 32 запитання з 23 тем, у кожному один пропуск і, на погляд моделі, лише одна
правильна відповідь. Тест не дає «Мій варіант теж правильний», тож варто перевірити, чи не підходить у якомусь
пропуску ще одна форма (зокрема латиноамериканська).

## Теми: подано як помилку, хоча в розмовній мові трапляється

| Тема (файл) | Що позначено помилкою | Що вважаємо правильним |
|---|---|---|
| gustar | *Yo gusto el chocolate*, *Ana gusta el té*, *¿La gusta?* | *Me gusta…*, *A Ana le gusta…*, *¿Le gusta?* |
| gustar | *Me gustan bailar y cantar* | *Me gusta bailar y cantar* |
| ser-estar, estar | *Mi madre está de Ucrania*, *¿Dónde es el baño?* | *es de Ucrania*, *¿Dónde está el baño?* |
| a-de | *Tengo a dos hermanos* | *Tengo dos hermanos* |
| comparatives (`-6`) | *más mayor que* | *mayor que* |
| weather (`-12`) | *Está mucho viento* | *Hace mucho viento* |
| negation | *Conozco a nadie en Bilbao* | *No conozco a nadie en Bilbao* |
| hay-estar (`-5`) | *En la clase están veinte estudiantes* | *En la clase hay veinte estudiantes* |

## Теми: формулювання, які варто перевірити

- **ser-estar, стаття:** *Está malo* перекладено як «хворий» (іспанське розмовне); про їжу це «несмачний».
- **saber-conocer-9:** ключ *Conoces*; у розмовній Іспанії чують і *¿Sabes algún restaurante bueno?*
- **tener:** *Tengo miedo a los perros*, із приміткою, що можливо й *miedo de*. Що звичніше в Іспанії?
- **ir-venir:** *¡Ya vengo!* більше не подано як помилку; чи десь так відповідають на оклик у значенні «іду»?
- **dates:** *el uno / el primero de enero* (стаття каже, що в Іспанії звичніше *uno*); `dates-11`: *¿A qué día
  estamos?* поруч із *¿A cuántos estamos?*
- **object-pronouns-10:** ключ *la* для *usted* до жінки; іспанець може чекати й *le* (leísmo de cortesía).
- **participle-19:** *La cena está hecha*: правильно, але звичніше *lista*.
- **question-words-19:** ціну читаємо *un euro con veinte*; в Іспанії частіше *un euro veinte*.
- **hay-14:** «Lo siento, hoy no ___ pan» приймає лише *hay*; у крамниці природно й *no tenemos*.
- **estar-8:** «¿tú ___ cansado?»: *eres cansado* теоретично означає «ти набридливий».
- **hay-estar-13, -14:** *Aquí están Marta y Pablo*, *En la mesa están las llaves*: чи звучить природно.
- **prepositions-time-16:** *por la tarde*; приймається й латиноамериканське *en la tarde*.
- **Регіональне, якого уникали:** *¿Dónde vas?*, *en la mañana*, *a la noche*, *y un cuarto*, *¿Qué horas son?*,
  *hay calor / hay sol*, *veinte y uno*. У вправах вони не є ні помилкою, ні відповіддю.

## Відоме обмеження рушія

У темі `accents-spelling` пари, що різняться лише знаком наголосу, `¿` чи великою літерою, не дають вправи
«Знайди помилку»: при вводі такі відмінності пробачаються. Наголоси перевіряються запитаннями з вибором і
суворими пропусками (`strict`).

## A2: що показати носієві мови

Подано як помилку або не згадано, хоча в мовленні трапляється:

- **perfecto-indefinido:** *hoy* з indefinido ніде не позначено як помилку; три пропуски мають підказку «(норма Іспанії)».
  *Ayer he ido* — помилка.
- **imperfecto, futuro-simple:** *habían / hubieron / habrán muchos…* — помилки (норма RAE).
- **indirect-object-pronouns:** laísmo (*La escribo*) — помилка; leísmo щодо чоловіка описано як прийнятний;
  *le* замість *les* не є неправильним варіантом, але в пропусках приймається лише *les*.
- **impersonal-se:** *se vende pisos* — помилка, хоча в оголошеннях трапляється.
- **deber:** *deber de* подано лише як припущення, *deber* — лише як обов'язок.
- **imperative-pronouns:** *sentaros, iros* згадано лише як розмовні.
- **traer-llevar, gerund-uses, condicional:** латиноамериканські вжитки (*traigo el vino a tu casa*,
  *tengo dos años viviendo*) та розмовне *yo que tú, iba* не згадано й не є варіантами відповіді.
- **connectors:** *Porque…* на початку речення не позначено як помилку; у статті на початку вчимо *como*.
- **exclamations:** *¡Qué casa bonita!* не використано як помилку.

Тексти для читання:

- **las-fallas-de-valencia:** факти (15–19 березня, петарди о 14:00 на plaza del Ayuntamiento, фігура, яку рятують
  голосуванням) записано з пам'яті й не звірено з джерелом.
- **el-tren-equivocado:** наступний поїзд із Сарагоси до Мадрида лише о 18:00 — умовність сюжету.

## B1: що показати носієві мови

Подано як помилку або не згадано, хоча в мовленні трапляється:

- **passive (passive-2, passive-9):** *se escribió por una profesora*, *se inauguraron por el rey* — помилка; частина мовців приймає.
- **verbs-prepositions-1:** *pienso sobre él* як неправильний варіант.
- **subjuntivo-emotions, subjuntivo-opinion:** *me alegro que*, *no estoy seguro que* без *de* — розмовне.
- **subjuntivo-opinion-3:** *Dudo que… estará* — неправильно за нормою.
- **past-tenses-narration:** *Anoche estuve leyendo cuando de repente se fue la luz* позначено як помилку; серед виправлень є *porque me dormí*, яке змінює зміст.
- **subjuntivo-forms:** як неправильну форму взято *pedamos*.
- **infinitive-clauses:** «коли особи різні, *al* замінюють на *cuando*» — спрощення (*Al llegar Ana, cenamos* теж правильно).
- **imperative-review-2:** *vayámonos* (формальне, рідкісне) не згадано.

Відповіді, які варто перевірити:

- **comparatives-extended-16:** *Tengo cada ___ menos tiempo* приймає лише *vez*; підходить і *día*.
- **change-verbs-19:** *quiere ___ médica*: підходить і *ser*.
- **por-para-extended-23, change-verbs-23, relative-prepositions-20, -21, tardar-durar-21:** не прийнято порядок слів з винесеним уперед членом речення (маркований, але можливий).

Тексти для читання B1:

- **el-movil-en-la-mesa:** *quizás en su casa la tele sea peor* (*su* — дім читачів); *al tercero, todos querrán hablar a la vez*.
- **los-paseos-del-abuelo:** *todavía vamos por el año 1975*; *¿Ve como no era tan difícil?* (*como* без наголосу).
- **busco-habitacion-en-valencia:** варіант *Que hubiera que pagar antes de ver la habitación* важкий для B1.
- **ocho-dias-en-el-camino:** *Hay gente que sale… para ser los primeros* (узгодження за змістом); *es un gran descanso*.
- **una-libreria-con-cien-duenos:** *Las paredes fueron pintadas por los alumnos* — навмисний газетний стиль.
- Тест рівня: **past-tenses-narration-7** (*eran las once y ___ mucho frío*, неправильний варіант *hizo*).
- Розділи «Fácil de confundir» іспанського шару B1 написано наново: їх варто прочитати цілими.

## B2: що показати носієві мови

Подано як помилку, хоча в мовленні або в Америці трапляється:

- **si-past-unreal:** *si habría sabido* (стаття згадує північ Іспанії).
- **articles-extended:** *este agua*, *mucho hambre*; *una aula* лише згадано як терпиме.
- **ser-estar-idioms:** *estoy todo oídos* (словникове *ser todo oídos*); *estar parado* «без роботи» (частіше *en paro*), *es muy parado* розмовне; *estar consciente de* лише згадано як американське.
- **sino-si-no:** *No llamó, sino escribió* без *que*.
- **cause-consequence-subjuntivo:** indicativo після *no porque* на початку, *no es que*, *de ahí que* (вправи 1, 2, 3, 11 і три пари).
- **subjuntivo-mood-change, reported-speech-extended:** *el hecho que*, *se quejó que*, *insisto que* без прийменника; *Avísale de que venga antes* (чи доречне *de* при проханні).
- **passive-impersonal-extended:** *se detuvieron a los ladrones*; *se le / se la considera*.
- **pronouns-extended:** laísmo (*la dije*), *le* для жінки й для речі; присвійний займенник при частинах тіла (*lavaros vuestras manos*, *se rompió su pierna*; *Me lavé mis manos* позначено як латиноамериканське); *Se beben leche*.
- **periphrases-participle:** *llevo leído cien páginas* без узгодження; *tengo ido*.
- **probar-intentar:** *El libro se trata de…*.
- **quantities-extended:** *onceavo piso* (тепер лише згадано в статті); узгодження після *la mayoría de…* і *más de uno*.
- **emphasis-cleft:** *Es con Ana quien quiero hablar* як помилка, *Es Ana con quien quiero hablar* як прийняте виправлення; *Fue ayer que la vi* лише в тексті статті як американське.
- **word-order:** *El libro que lo escribió mi padre*; *Dinero no lo tengo* (хибний варіант у вправі 11); прийнято *No la he visto esta película*.
- **connectors-formal:** кома після звертання в листі (норма RAE: двокрапка); *Le agradecería que me envíe* не прийнято.
- **american-spanish:** *Ustedes sois* позначено як регіональне (Андалусія); *vos tenéis* лише як хибний варіант у запитанні про Аргентину; у вправі 9 перуанець каже *Hoy desayuné tarde* (безпечніше Мексика чи Аргентина).
- **subjuntivo-sequence:** *Me gustaría que vengas* лише згадано як американське.

Формулювання й відповіді, які варто перевірити:

- **Форми на -se:** там, де потрібне *hubiera*, вправи приймають і *hubiese*; у виправленнях помилок подано лише *-ra*.
- **pluscuamperfecto-subjuntivo, condicional-compuesto:** *hubiera* замість *habría* в головній частині прийнято; після почуттів у минулому *Me alegré de que vinieras* названо теж правильним.
- **si-past-unreal:** у *Si no lo ___ (ser), ayer habría hablado…* прийнято лише *fuera / fuese*.
- **conditional-connectors:** *De saber que venías, habría comprado…*, *En caso de que no encontraras…, llámame*, *Me voy como no te calles* (усе прийнято).
- **como-si:** *como si* + indicativo (*Pues como si no comes en una semana*) лише для розпізнавання; *¡Ni que fuera…!*.
- **wishes:** для вже складеного іспиту прийнято *haya aprobado, apruebe, aprobara, aprobase*.
- **concessive-clauses:** *Por más caro que sea* поруч із *por muy caro*; *A pesar de que no lo merezcas*.
- **time-clauses-extended:** *hasta que no llegues* як необов'язкове й правильне; у вправі 18 прийнято *hube salido*.
- **change-verbs-extended:** *enfermé* (Іспанія) і *me enfermé* (Америка), обидва прийнято; *Me quedé loco con el precio*.
- **periphrases-gerund:** *vete preparando / ve preparando*, *ha venido contando / viene contando*; **periphrases-infinitive:** *echar a* лише з рухом.
- **prepositions-extended:** *por más de dos horas* поруч із *durante*; *Espérame, vuelvo en una hora* як виправлення.
- **infinitive-extended:** *vi cómo cruzaba*.
- **accent-rules:** *sólo*, *éste* названо «ще трапляється, не груба помилка»; *guion* без наголосу.
- **word-formation:** приймається лише *exmarido*.
- **augmentatives:** відтінки *amigotes*, *grandote*, *flacucho*.
- **conversation-markers:** *en plan*, *tío* як розмовні й іспанські; порядок *Salir es que no me apetece* (вправа 22).
- Розділи «Fácil de confundir» іспанського шару B2 написано наново: їх варто прочитати цілими. Нові короткі іспанські приклади є й у розділах пасток англійського та німецького шарів.
- Тексти B2: факти в *a-que-huele-la-lluvia* (петрикор, 1964; зйомка 2015 року; геосмін) записано з пам'яті; дослідження в *hablar-con-un-desconocido* вигадане (це сказано в описі).

## C1: що показати носієві мови

Подано як помилку, хоча в мовленні або в регіонах трапляється:

- **conditional-variants:** *Yo que tú, se lo digo hoy mismo*; у поясненні вправи 1 варіант *con mandarme* має різні підмети; тег «siempre y cuando» у статті не згадано.
- **imperfecto-nuances:** *en cuanto terminaba la reunión, llamé*.
- **mood-speaker-view:** *Imagina que mañana te darían*; *no significa que* + indicativo; вправа 9 (*esté*).
- **relative-mood:** дистрактори з condicional у вправах 1, 5, 6.
- **subjuntivo-fixed:** *No es muy original la película que digamos*.
- **result-intensive:** *El susto fue tanto que*, *hasta el punto que*.
- **enterarse-darse-cuenta, government-advanced:** *me enteré que*, *la condición que* (queísmo).
- **se-verb-pairs:** *La novela se trata de*.
- **correlatives:** *Cuanto más gente*, *Tanto mi hermano como mi hermana vive*.
- **change-verbs-advanced:** *se hace el víctima*, *se hicieron la dormida*, *se hace sordo*, *me hace nervioso*; у статті *ponerse sordo* як «справді оглухнути» (природно *quedarse sordo*).
- **determiners-formal:** *en calidad de un testigo*; вступ каже, що майже всі ці слова без артикля, хоча *el citado* й *este último* його мають.
- **free-indirect-style:** *nadie lo ayudará* після минулої рамки.
- **word-formation-advanced:** *analización*; **asistir-atender:** *atendí a la boda*.
- **clitics-norm:** *les vi* про чоловіків; *Se los dije* і *La vi a Marta* позначено як регіональні (у вправи не потрапляють).
- **attenuation:** *Me temo que sea demasiado tarde*.
- **press-language:** *desmiente que va a cerrar* (поза вправами).
- **speech-markers:** *Es como que no le importa*, *A todo esto, Ana dónde está*.
- **agreement-advanced:** *Más de uno se han quejado*, *Me gustan nadar y correr*, *Van a haber / habrán*.
- **american-spanish-advanced:** регіони для *bravo, tirar, ¡Había sido tarde!, ¿qué tan…?, coger*.
- **relative-formal:** *aquellos años cuando* подано як рівноцінне *aquellos años en que*.
- **argument-markers-11:** пояснення каже, що *fuere* живе лише в сталих висловах (є ще в законах).
- **common-errors-c1, press-language:** обсяг у плані (`syllabus.json`) ширший за статті: *bajo mi punto de vista*, *hacer sentido*, інфінітив без дієслова й *desmentir que* + indicativo вже не подано як прості помилки.
- **prepositions-extended-17** (B2): пояснення не згадує *en torno a*.

Відповіді й порядок слів, які варто перевірити:

- Додано як прийнятні: *ganara / ganase* після *nadie sabía que* (narrative-tenses-16); *Volvería años después a su ciudad*; *Donde te guste más puedes sentarte*.
- Не прийнято: *De la noticia me enteré por la radio* (enterarse-darse-cuenta-22); *Ante el juez declaró en calidad de testigo* (determiners-formal-24); у парі *Al despedirse, no sabía que volverá…* серед виправлень немає *volviera / volviese*.
- Норми RAE перевірено лише за пошуковими підсумками: сайт rae.es автоматичні запити не пускає.

Тексти для читання C1:

- Вигадані назви й особи: Robledal de la Sierra, Rosario Moreno Gil; Nuria Salas; роман *La voz de las horas*, Elvira Sanchís, Virtudes Lago; Valdeserna del Río, Julia Arranz, Andrés Lobo (усі цифри: 1961, 14 %, 64 родини, 40 000 людей, 2000 відвідувачів); Eusebio Llorente; Amparo Ruiz.
- Твердження про світ, не перевірені за джерелами: *El archivo de los árboles* (кільця, центральноєвропейський ряд понад 10 000 років, датування церков, кораблів та інструментів); *Ahorita* (Вальядолід і laísmo, мексиканське *ahorita*, сімейне *usted* у Боготі, voseo, *se los dije*, *coger*, «кожен десятий носій живе в Іспанії»); *Todavía no nos han presentado* (*usted* у Лімі; слуги й *tú*); настроювач (понад 200 струн, чисті квінти й октави); аудіодескрипція в театрі.
- Стиль: *le salió bordada*, *Suspendida por malhablada*; *tengo que dejarle* (leísmo de cortesía), *Color lluvia*; *La mayoría se marcharon*, *no quedan ni bar ni sombra* (множина навмисна); *Procédase a…* поруч з особистим тоном, *se acepta su petición* чи *se estima*; у примітці до *El cuarto intento* цитату *aquella chica era una sobrina* скорочено (у тексті *aquella chica tan seria era una sobrina*).

Шари пояснень C1: у розділах пасток (англійською, німецькою) та «Fácil de confundir» (іспанською) є нові короткі приклади, яких немає в базі, наприклад *Habrá salido*, *Es todo lo que sé*, *Perdí el tren*, *No abre hasta las diez*, *Echo en falta el pasaporte*, *No lo haré, así me lo pidan de rodillas*, *Existieron quejas*, *el presidente en funciones*; пара *quien quiera / quienquiera que* теж нова.

## C2: що показати носієві мови

Теми (партії 26–28):

- `untranslatable-particles`: *¡y tan…!*, *anda que…*, *a que…*, *ya has podido avisar*; переклад *toda la tarde*.
- `irony-litotes`, `rhetorical-questions`: наскільки природні іронічні формули та порядок слів у риторичних запитаннях (*Yo cuándo te he pedido nada*).
- `parallelism-essay`, `text-cohesion`: *no solo… sino que además*, *lo anterior*, *pese a ello* в різних позиціях.
- `collocations-precise`: *hacer caso omiso de / a*, *ejercer influencia sobre / en / entre*, перехідне *cundir*.
- `native-speaker-errors`: тон щодо форм *dijistes*, *detentar* у значенні *tener*, *onceavo* замість *undécimo*, *statu quo*.
- `colloquial-spain-regions`, `american-spanish-regions`: межі регіонів, шанобливий тон, *si tendría*, *para yo entender*, змішування *ustedes* з *os*.
- `absolute-constructions`: *salvadas las distancias*, *una vez en casa*.
- `ra-form-archaic`, `future-subjunctive`, `classical-spanish`, `literary-enclitics`: архаїчні форми (*cantara* як pluscuamperfecto, *hubiere*, *Sentose*, *haber* у значенні *tener*) і вказівки про те, де їх ще можна зустріти.
- `legal-contract-language`: формули договорів (*so pena de*, *el arrendatario*).
- `adolecer-carecer`, `prever-proveer`, `infligir-infringir`: межі між парами; *quisiera que vengas*.

Тексти C2: діалектне змішування *ustedes* з *os* у *Ya veremos*; навмисні помилки в листі *Carta de un lector con sed*; у *Se alquila balcón* хазяйка повертає заставу в десять євро, хоча текст згадує лише шістдесят євро оплати.

Шари пояснень C2: у розділах пасток є нові короткі приклади, яких немає в базі, наприклад *El proyecto carece de planificación*, *Me muero de hambre*, *Las vi cansadas*, *ora ríe, ora llora*, *Terminado el trabajo, nos fuimos*, *infligir una derrota a un rival*, *quien incumpla la norma*.
