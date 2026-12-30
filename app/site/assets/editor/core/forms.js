(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};

  function field(id, ru, en, auto, multiline) {
    return {
      id,
      labels: { ru, en },
      auto: auto !== false,
      multiline: Boolean(multiline)
    };
  }

  // Библиотека типографских бланков. Это не свободный текст: в шаблоне
  // перечислены поля, а значения хранятся в обычных текстовых блоках листа.
  // Пустые подчёркнутые строки — часть напечатанного бланка (повторяются
  // с оригинала); зачёркнутая должность, наоборот, является значением поля.
  function witnessProtocolHtml(lang) {
    if (lang === "en") {
      return [
        '  <div class="pf-meta">',
        '    <div class="pf-form-no">Form No. 8</div>',
        '    <div class="pf-docrow">',
        '      <span class="pf-print">Case No.</span>',
        '      <span class="pf-field pf-field--case" data-form-field="caseNo"></span>',
        '      <span class="pf-print">195</span><span class="pf-field pf-field--year" data-form-field="caseYearDigit"></span><span class="pf-print">.</span>',
        '    </div>',
        '  </div>',
        '  <div class="pf-title">Protocol</div>',
        '  <div class="pf-subtitle">witness examination</div>',
        '  <div class="pf-row pf-date-row">',
        '    <span class="pf-print">«</span><span class="pf-field pf-field--day" data-form-field="day"></span><span class="pf-print">»</span>',
        '    <span class="pf-field pf-field--month" data-form-field="month"></span>',
        '    <span class="pf-tight"><span class="pf-print">195</span><span class="pf-field pf-field--year" data-form-field="yearDigit"></span></span>',
        '    <span class="pf-print">Investigator,</span>',
        '    <span class="pf-print">Prosecutor’s Office</span>',
        '    <span class="pf-field pf-field--city" data-form-field="prosecutorCity"></span>',
        '  </div>',
        '  <div class="pf-head">',
        '    <span class="pf-print">Sverdlovsk Region district</span>',
        '    <span class="pf-head__panel">',
        '      <span class="pf-field pf-head__rank" data-form-field="prosecutorRank"></span>',
        '      <span class="pf-field pf-head__name" data-form-field="prosecutorName"></span>',
        '    </span>',
        '    <span></span>',
        '    <span class="pf-caption pf-caption--center">class rank,</span>',
        '    <span class="pf-caption pf-caption--center">surname</span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">questioned at</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="interrogationOffice"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="interrogationOfficeLine2"></span>',
        '  </div>',
        '  <div class="pf-prefix-line">',
        '    <span class="pf-rule pf-rule--prefix" aria-hidden="true"></span> <span class="pf-print">as a witness, under Arts. 162–168 of the RSFSR Criminal Procedure Code</span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">1. Surname, first name and patronymic</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="fio"></span>',
        '  </div>',
        '  <div class="pf-cols">',
        '    <div class="pf-col pf-col--year">',
        '      <span class="pf-print">2. Year of birth</span>',
        '      <span class="pf-field pf-field--num" data-form-field="birthYear"></span>',
        '    </div>',
        '    <div class="pf-col pf-col--place">',
        '      <span class="pf-print">3. Place of birth</span>',
        '      <span class="pf-field pf-field--grow" data-form-field="birthPlace"></span>',
        '    </div>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="birthPlaceLine2"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">4. Nationality</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="nationality"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">5. Party affiliation (CPSU card no. and service record)</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="party"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">6. Education (which institution and when graduated)</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="education"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="educationLine2"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">7. Occupation: a) at present – place of work and position held</span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="occupationCurrent"></span>',
        '  </div>',
        '  <div class="pf-row pf-row--indent">',
        '    <span class="pf-print">b) at the time to which the testimony relates</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="occupationAtTime"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="occupationAtTimeLine2"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">8. Criminal record</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="criminalRecord"></span>',
        '  </div>',
        '  <div class="pf-caption pf-caption--center">when, by which court, under which article of the Criminal Code and</div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="punishment"></span>',
        '  </div>',
        '  <div class="pf-caption pf-caption--center">penalty</div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">9. Permanent address (full address and telephone number)</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="address"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="addressLine2"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">10. Passport (number, date and issuing authority)</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="passport"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">11. Relationship to the accused</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="relation"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="relationLine2"></span>',
        '  </div>',
        '  <div class="pf-warning">Warned of liability under part one of Article 92 of the RSFSR Criminal Code for refusing to testify and under Article 95 of the RSFSR Criminal Code for knowingly giving false testimony.</div>',
        '  <div class="pf-signature">',
        '    <span class="pf-field pf-field--signature" data-form-field="signature"></span>',
        '    <div class="pf-signature-label">signature</div>',
        '  </div>'
      ].join("\n");
    }
    return [
      '  <div class="pf-meta">',
      '    <div class="pf-form-no">Ф. № 8</div>',
      '    <div class="pf-docrow">',
      '      <span class="pf-print">Д. №</span>',
      '      <span class="pf-field pf-field--case" data-form-field="caseNo"></span>',
      '      <span class="pf-print">195</span><span class="pf-field pf-field--year" data-form-field="caseYearDigit"></span><span class="pf-print">г.</span>',
      '    </div>',
      '  </div>',
      '  <div class="pf-title">Протокол</div>',
      '  <div class="pf-subtitle">допроса свидетеля</div>',
      '  <div class="pf-row pf-date-row">',
      '    <span class="pf-print">«</span><span class="pf-field pf-field--day" data-form-field="day"></span><span class="pf-print">»</span>',
      '    <span class="pf-field pf-field--month" data-form-field="month"></span>',
      '    <span class="pf-tight"><span class="pf-print">195</span><span class="pf-field pf-field--year" data-form-field="yearDigit"></span></span><span class="pf-print">г.</span>',
      '    <span class="pf-print">Следователь</span>',
      '    <span class="pf-print">Прокуратуры</span>',
      '    <span class="pf-field pf-field--city" data-form-field="prosecutorCity"></span>',
      '  </div>',
      '  <div class="pf-head">',
      '    <span class="pf-print">района Свердловской области</span>',
      '    <span class="pf-head__panel">',
      '      <span class="pf-field pf-head__rank" data-form-field="prosecutorRank"></span>',
      '      <span class="pf-field pf-head__name" data-form-field="prosecutorName"></span>',
      '    </span>',
      '    <span></span>',
      '    <span class="pf-caption pf-caption--center">классный чин,</span>',
      '    <span class="pf-caption pf-caption--center">фамилия</span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">допросил в</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="interrogationOffice"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="interrogationOfficeLine2"></span>',
      '  </div>',
      '  <div class="pf-prefix-line">',
      '    <span class="pf-rule pf-rule--prefix" aria-hidden="true"></span> <span class="pf-print">в качестве свидетеля, с соблюдением ст. ст. 162–168 УПК РСФСР</span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">1. Фамилия, имя и отчество</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="fio"></span>',
      '  </div>',
      '  <div class="pf-cols">',
      '    <div class="pf-col pf-col--year">',
      '      <span class="pf-print">2. Год рождения</span>',
      '      <span class="pf-field pf-field--num" data-form-field="birthYear"></span>',
      '    </div>',
      '    <div class="pf-col pf-col--place">',
      '      <span class="pf-print">3. Место рождения</span>',
      '      <span class="pf-field pf-field--grow" data-form-field="birthPlace"></span>',
      '    </div>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="birthPlaceLine2"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">4. Национальность</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="nationality"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">5. Партийность (если член КПСС, то указать № п/б и стаж)</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="party"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">6. Образование (какое учебное заведение окончил и когда)</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="education"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="educationLine2"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">7. Занятие: а) в настоящее время – место работы и занимаемая должность</span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="occupationCurrent"></span>',
      '  </div>',
      '  <div class="pf-row pf-row--indent">',
      '    <span class="pf-print">б) в момент, к которому относятся показания</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="occupationAtTime"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="occupationAtTimeLine2"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">8. Судимость</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="criminalRecord"></span>',
      '  </div>',
      '  <div class="pf-caption pf-caption--center">когда, каким судом, по какой статье № УК и</div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="punishment"></span>',
      '  </div>',
      '  <div class="pf-caption pf-caption--center">мера наказания</div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">9. Постоянное местожительство (точный адрес и № телефона)</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="address"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="addressLine2"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">10. Паспорт (№ и когда и кем выдан)</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="passport"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">11. В каких отношениях состоит с обвиняемым</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="relation"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="relationLine2"></span>',
      '  </div>',
      '  <div class="pf-warning">Об ответственности по первой части ст. 92 УК РСФСР за отказ от дачи показаний и по ст. 95 УК РСФСР за дачу заведомо ложных показаний предупрежден.</div>',
      '  <div class="pf-signature">',
      '    <span class="pf-field pf-field--signature" data-form-field="signature"></span>',
      '    <div class="pf-signature-label">подпись</div>',
      '  </div>'
    ].join("\n");
  }

  function witnessContinuationHtml(lang, withLead) {
    if (withLead) {
      const lead = lang === "en" ? "The witness testified:" : "Свидетель показал:";
      return '<div class="pf-continuation pf-continuation--lead"><span class="pf-print">' + lead +
        '</span> <span class="pf-field pf-continuation__ink" data-form-field="testimony"></span></div>';
    }
    return '<div class="pf-continuation pf-continuation--plain"><div class="pf-field pf-continuation__ink" data-form-field="testimony"></div></div>';
  }

  function witnessFlexibleProtocolHtml(lang) {
    const html = witnessProtocolHtml(lang);
    const marker = lang === "en"
      ? '<span class="pf-print">Investigator,</span>'
      : '<span class="pf-print">Следователь</span>';
    const start = html.indexOf(marker);
    const end = html.indexOf('  <div class="pf-prefix-line">');
    if (start < 0 || end < 0) return html;
    const header = [
      '</div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="officialLine"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="officialLine2"></span>',
      '  </div>',
      ''
    ].join("\n");
    return html.slice(0, start) + header + html.slice(end) +
      '\n  <div class="pf-row"><span class="pf-field pf-field--grow" data-form-field="afterSignature"></span></div>';
  }

  function witnessProsecutorProtocolHtml(lang) {
    const html = witnessProtocolHtml(lang);
    return lang === "en"
      ? html.replace(/<span class="pf-print">Investigator,<\/span>\s*<span class="pf-print">Prosecutor’s Office<\/span>/, '<span class="pf-print">Prosecutor</span>')
      : html.replace(/<span class="pf-print">Следователь<\/span>\s*<span class="pf-print">Прокуратуры<\/span>/, '<span class="pf-print">Прокурор</span>');
  }

  function witnessDepartmentProtocolHtml(lang) {
    const html = witnessProtocolHtml(lang);
    const marker = lang === "en"
      ? '<span class="pf-print">Investigator,</span>'
      : '<span class="pf-print">Следователь</span>';
    const start = html.indexOf(marker);
    const end = html.indexOf('  <div class="pf-prefix-line">');
    if (start < 0 || end < 0) return html;
    const prefix = lang === "en" ? "Prosecutor, Investigation Department" : "Прокурор следственного отдела";
    const header = [
      '</div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="headerLead"></span>',
      '    <span class="pf-print">' + prefix + '</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="prosecutorOffice"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="prosecutorRank"></span>',
      '    <span class="pf-field pf-field--grow" data-form-field="prosecutorName"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="officialTail"></span>',
      '  </div>',
      ''
    ].join("\n");
    return html.slice(0, start) + header + html.slice(end) +
      '\n  <div class="pf-row"><span class="pf-field pf-field--grow" data-form-field="afterSignature"></span></div>';
  }

  function expertInterrogationHtml(lang) {
    if (lang === "en") {
      return [
        '  <div class="pf-meta">',
        '    <div class="pf-form-no">Form No. 3</div>',
        '  </div>',
        '  <div class="pf-title">Protocol</div>',
        '  <div class="pf-subtitle">expert examination</div>',
        '  <div class="pf-row pf-date-row">',
        '    <span class="pf-field pf-field--day" data-form-field="day"></span>',
        '    <span class="pf-field pf-field--month" data-form-field="month"></span>',
        '    <span class="pf-tight"><span class="pf-print">195</span><span class="pf-field pf-field--year" data-form-field="yearDigit"></span></span><span class="pf-print">.</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="prosecutorTitle"></span>',
        '    <s>Investigator</s>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="prosecutorOffice"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="prosecutorRank"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-caption">(surname)</span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="prosecutorName"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">questioned, in compliance with Arts. 169–173 of the Code of Criminal Procedure, the below-named person as an expert, who gave the following information about himself:</span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">1. Surname, first name and patronymic</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="fio"></span>',
        '  </div>',
        '  <div class="pf-cols">',
        '    <div class="pf-col pf-col--year">',
        '      <span class="pf-print">2. Year of birth</span>',
        '      <span class="pf-field pf-field--num" data-form-field="birthYear"></span>',
        '    </div>',
        '    <div class="pf-col pf-col--place">',
        '      <span class="pf-print">3. Place of birth</span>',
        '      <span class="pf-field pf-field--grow" data-form-field="birthPlace"></span>',
        '    </div>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="birthPlaceLine2"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">4. Education: a) state which educational institution you graduated from, when and where</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="education"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="educationLine2"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">b) state what special training or professional qualification in your specialty you received, when and where</span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="specialTraining"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">c) whether you have works, writings, inventions or awards in your specialty</span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="works"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">5. Length of service in your specialty</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="experience"></span>',
        '  </div>',
        '  <div class="pf-caption pf-caption--center">(state principal positions)</div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">6. Position currently held</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="position"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">7. Party affiliation (if a CPSU member, state length of membership)</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="party"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">8. Criminal record</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="criminalRecord"></span>',
        '  </div>',
        '  <div class="pf-caption">when, by which court, under which article of the Criminal Code, and the penalty imposed</div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">9. Permanent place of residence, full address and telephone number</span>',
        '    <span class="pf-field pf-field--grow" data-form-field="address"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-field pf-field--grow" data-form-field="addressLine2"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">Expert</span>',
        '    <span class="pf-field pf-field--signature" data-form-field="expertSignature"></span>',
        '  </div>',
        '  <div class="pf-row">',
        '    <span class="pf-print">Investigator</span>',
        '    <span class="pf-field pf-field--signature" data-form-field="investigatorSignature"></span>',
        '  </div>'
      ].join("\n");
    }
    return [
      '  <div class="pf-meta">',
      '    <div class="pf-form-no">Форма № 3</div>',
      '  </div>',
      '  <div class="pf-title">Протокол</div>',
      '  <div class="pf-subtitle">допроса эксперта</div>',
      '  <div class="pf-row pf-date-row">',
      '    <span class="pf-field pf-field--day" data-form-field="day"></span>',
      '    <span class="pf-field pf-field--month" data-form-field="month"></span>',
      '    <span class="pf-tight"><span class="pf-print">195</span><span class="pf-field pf-field--year" data-form-field="yearDigit"></span></span><span class="pf-print">г.</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="prosecutorTitle"></span>',
      '    <s>Следователь</s>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="prosecutorOffice"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="prosecutorRank"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-caption">(фамилия)</span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="prosecutorName"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">допрашивал с соблюдением ст. ст. 169—173 УПК в качестве эксперта нижепоименованного, давшего о себе следующие сведения:</span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">1. Фамилия, имя, отчество</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="fio"></span>',
      '  </div>',
      '  <div class="pf-cols">',
      '    <div class="pf-col pf-col--year">',
      '      <span class="pf-print">2. Год рождения</span>',
      '      <span class="pf-field pf-field--num" data-form-field="birthYear"></span>',
      '    </div>',
      '    <div class="pf-col pf-col--place">',
      '      <span class="pf-print">3. Место рождения</span>',
      '      <span class="pf-field pf-field--grow" data-form-field="birthPlace"></span>',
      '    </div>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="birthPlaceLine2"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">4. Образование: а) указать какое, когда и где окончил учебное заведение</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="education"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="educationLine2"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">б) указать какую, когда и где получил специальную подготовку или производственную квалификацию по своей специальности</span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="specialTraining"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">в) имеет ли труды, сочинения, изобретения, награды по работе по своей специальности</span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="works"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">5. Стаж по своей специальности</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="experience"></span>',
      '  </div>',
      '  <div class="pf-caption pf-caption--center">(указать основные должности)</div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">6. Занимаемая в настоящее время должность</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="position"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">7. Партийность (если член КПСС, указать стаж)</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="party"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">8. Судимость</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="criminalRecord"></span>',
      '  </div>',
      '  <div class="pf-caption">когда, каким судом, по какой статье УК и мера наказания</div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">9. Постоянное местожительство, точный адрес и № телефона</span>',
      '    <span class="pf-field pf-field--grow" data-form-field="address"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-field pf-field--grow" data-form-field="addressLine2"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">Эксперт</span>',
      '    <span class="pf-field pf-field--signature" data-form-field="expertSignature"></span>',
      '  </div>',
      '  <div class="pf-row">',
      '    <span class="pf-print">Следователь</span>',
      '    <span class="pf-field pf-field--signature" data-form-field="investigatorSignature"></span>',
      '  </div>'
    ].join("\n");
  }

  function expertConclusionHtml(lang) {
    const title = lang === "en"
      ? "Text of the expert conclusion*)"
      : "Текст заключения экспертизы*)";
    const footnote = lang === "en"
      ? "*) The text should begin with a statement of the questions posed by the investigation and a list of the materials on the basis of which the conclusion is given. The content of the expert conclusion consists of the following parts: 1) description of the methods and procedures applied by the expert in the course of the examination; 2) statement (description) of the results obtained by the expert; 3) conclusions of the examination (answers to the questions posed)."
      : "*) Текст должен начинаться с изложения вопросов, поставленных следствием, и перечисления материалов, на основании которых заключение дается. Содержание экспертного заключения состоит из следующих частей: 1) описание методов и процедур, примененных экспертом в процессе исследования, 2) изложение (описание) полученных экспертом результатов, 3) выводы экспертизы (ответы на поставленные вопросы).";
    return [
      '<div class="pf-continuation pf-continuation--plain">',
      '  <div class="pf-subtitle">' + title + '</div>',
      '  <div class="pf-field pf-continuation__ink" data-form-field="conclusionText"></div>',
      '  <div class="pf-caption">' + footnote + '</div>',
      '</div>'
    ].join("\n");
  }

  function expertContinuationHtml() {
    return '<div class="pf-continuation pf-continuation--plain"><div class="pf-field pf-continuation__ink" data-form-field="conclusionText"></div></div>';
  }

  const templates = [
    {
      id: "witness-protocol-1959-v1",
      version: 3,
      originLang: "ru",
      names: {
        ru: "Протокол допроса свидетеля — бланк 1959",
        en: "Witness examination record — 1959 form"
      },
      descriptions: {
        ru: "Первый лист типографского бланка: дата, прокурор, анкетные данные свидетеля и подпись. Пустые подчёркнутые строки повторяют оригинал.",
        en: "First page of the printed form: date, prosecutor, witness identification and signature. The empty ruled lines follow the original."
      },
      fields: [
        field("caseNo", "№ дела в верхнем реквизите", "Case number in the top line", false),
        field("caseYearDigit", "Последняя цифра года в верхнем реквизите", "Last digit of the year in the top line", false),
        field("day", "Число допроса", "Day of examination"),
        field("month", "Месяц допроса", "Month of examination"),
        field("yearDigit", "Последняя цифра года", "Last digit of the year"),
        field("prosecutorCity", "Город прокурора", "Prosecutor’s city", false),
        field("prosecutorRank", "Классный чин прокурора", "Prosecutor’s class rank"),
        field("prosecutorName", "Фамилия прокурора", "Prosecutor’s surname", false),
        field("interrogationOffice", "Где допрашивали", "Interrogation office"),
        field("interrogationOfficeLine2", "Продолжение строки «допросил в»", "Continuation of the “questioned at” line"),
        field("fio", "1. Фамилия, имя и отчество", "1. Surname, first name and patronymic", false),
        field("birthYear", "2. Год рождения", "2. Year of birth"),
        field("birthPlace", "3. Место рождения", "3. Place of birth", false),
        field("birthPlaceLine2", "3. Продолжение строки места рождения", "3. Continuation of place of birth", false),
        field("nationality", "4. Национальность", "4. Nationality"),
        field("party", "5. Партийность", "5. Party affiliation"),
        field("education", "6. Образование", "6. Education"),
        field("educationLine2", "6. Продолжение строки образования", "6. Continuation of education"),
        field("occupationCurrent", "7а. Занятие в настоящее время", "7a. Current occupation"),
        field("occupationAtTime", "7б. Занятие в момент показаний", "7b. Occupation at the time of testimony"),
        field("occupationAtTimeLine2", "7б. Продолжение строки занятия", "7b. Continuation of occupation"),
        field("criminalRecord", "8. Судимость", "8. Criminal record"),
        field("punishment", "8. Мера наказания", "8. Penalty"),
        field("address", "9. Постоянное местожительство", "9. Permanent address", false),
        field("addressLine2", "9. Продолжение адреса", "9. Continuation of address", false),
        field("passport", "10. Паспорт", "10. Passport"),
        field("relation", "11. Отношение к обвиняемому", "11. Relationship to the accused"),
        field("relationLine2", "11. Продолжение строки отношений", "11. Continuation of relationship"),
        field("signature", "Подпись свидетеля", "Witness’s signature", false)
      ],
      html: {
        ru: witnessProtocolHtml("ru"),
        en: witnessProtocolHtml("en")
      }
    },
    {
      id: "witness-protocol-prosecutor-1959-v1",
      version: 1,
      originLang: "ru",
      names: {
        ru: "Протокол допроса свидетеля — бланк 1959, прокурор",
        en: "Witness examination record — 1959 prosecutor’s form"
      },
      descriptions: {
        ru: "Тот же бланк 1959 года на 29 полей, но шапка начинается словом «Прокурор» вместо «Следователь Прокуратуры».",
        en: "The same 1959 form with 29 fields, headed “Prosecutor” instead of “Investigator, Prosecutor’s Office”."
      },
      fields: [
        field("caseNo", "№ дела в верхнем реквизите", "Case number in the top line", false),
        field("caseYearDigit", "Последняя цифра года в верхнем реквизите", "Last digit of the year in the top line", false),
        field("day", "Число допроса", "Day of examination"),
        field("month", "Месяц допроса", "Month of examination"),
        field("yearDigit", "Последняя цифра года", "Last digit of the year"),
        field("prosecutorCity", "Город прокурора", "Prosecutor’s city", false),
        field("prosecutorRank", "Классный чин прокурора", "Prosecutor’s class rank"),
        field("prosecutorName", "Фамилия прокурора", "Prosecutor’s surname", false),
        field("interrogationOffice", "Где допрашивали", "Interrogation office"),
        field("interrogationOfficeLine2", "Продолжение строки «допросил в»", "Continuation of the “questioned at” line"),
        field("fio", "1. Фамилия, имя и отчество", "1. Surname, first name and patronymic", false),
        field("birthYear", "2. Год рождения", "2. Year of birth"),
        field("birthPlace", "3. Место рождения", "3. Place of birth", false),
        field("birthPlaceLine2", "3. Продолжение строки места рождения", "3. Continuation of place of birth", false),
        field("nationality", "4. Национальность", "4. Nationality"),
        field("party", "5. Партийность", "5. Party affiliation"),
        field("education", "6. Образование", "6. Education"),
        field("educationLine2", "6. Продолжение строки образования", "6. Continuation of education"),
        field("occupationCurrent", "7а. Занятие в настоящее время", "7a. Current occupation"),
        field("occupationAtTime", "7б. Занятие в момент показаний", "7b. Occupation at the time of testimony"),
        field("occupationAtTimeLine2", "7б. Продолжение строки занятия", "7b. Continuation of occupation"),
        field("criminalRecord", "8. Судимость", "8. Criminal record"),
        field("punishment", "8. Мера наказания", "8. Penalty"),
        field("address", "9. Постоянное местожительство", "9. Permanent address", false),
        field("addressLine2", "9. Продолжение адреса", "9. Continuation of address", false),
        field("passport", "10. Паспорт", "10. Passport"),
        field("relation", "11. Отношение к обвиняемому", "11. Relationship to the accused"),
        field("relationLine2", "11. Продолжение строки отношений", "11. Continuation of relationship"),
        field("signature", "Подпись свидетеля", "Witness’s signature", false)
      ],
      html: {
        ru: witnessProsecutorProtocolHtml("ru"),
        en: witnessProsecutorProtocolHtml("en")
      }
    },
    {
      id: "witness-protocol-prosecutor-department-1959-v1",
      version: 1,
      originLang: "ru",
      names: {
        ru: "Протокол допроса свидетеля — бланк 1959, Прокурор следственного отдела",
        en: "Witness examination record — 1959 investigation department prosecutor’s form"
      },
      descriptions: {
        ru: "Тот же бланк 1959 года на 11 анкетных пунктов. Печатается «Прокурор следственного отдела»; остальная часть шапки вводится отдельными полями, чтобы сохранить формулировки оригинала.",
        en: "The same 1959 form with items 1–11. The printed heading is “Prosecutor, Investigation Department”; the rest of the header is kept in separate fields to preserve the original wording."
      },
      fields: [
        field("caseNo", "№ дела в верхнем реквизите", "Case number in the top line", false),
        field("caseYearDigit", "Последняя цифра года в верхнем реквизите", "Last digit of the year in the top line", false),
        field("day", "Число допроса", "Day of examination"),
        field("month", "Месяц допроса", "Month of examination"),
        field("yearDigit", "Последняя цифра года", "Last digit of the year"),
        field("headerLead", "Вводное слово перед должностью (например, город)", "Lead-in before the office (for example, city)", false),
        field("prosecutorOffice", "Прокуратура / область после «следственного отдела»", "Prosecutor’s office after “investigation department”", false),
        field("prosecutorRank", "Классный чин", "Class rank"),
        field("prosecutorName", "Фамилия", "Surname", false),
        field("officialTail", "Остальная часть шапки: «сего числа», «допросил в…»", "Rest of the header: “this date”, “questioned at…”", false),
        field("fio", "1. Фамилия, имя и отчество", "1. Surname, first name and patronymic", false),
        field("birthYear", "2. Год рождения", "2. Year of birth"),
        field("birthPlace", "3. Место рождения", "3. Place of birth", false),
        field("birthPlaceLine2", "3. Продолжение строки места рождения", "3. Continuation of place of birth", false),
        field("nationality", "4. Национальность", "4. Nationality"),
        field("party", "5. Партийность", "5. Party affiliation"),
        field("education", "6. Образование", "6. Education"),
        field("educationLine2", "6. Продолжение строки образования", "6. Continuation of education"),
        field("occupationCurrent", "7а. Занятие в настоящее время", "7a. Current occupation"),
        field("occupationAtTime", "7б. Занятие в момент показаний", "7b. Occupation at the time of testimony"),
        field("occupationAtTimeLine2", "7б. Продолжение строки занятия", "7b. Continuation of occupation"),
        field("criminalRecord", "8. Судимость", "8. Criminal record"),
        field("punishment", "8. Мера наказания", "8. Penalty"),
        field("address", "9. Постоянное местожительство", "9. Permanent address", false),
        field("addressLine2", "9. Продолжение адреса", "9. Continuation of address", false),
        field("passport", "10. Паспорт", "10. Passport"),
        field("relation", "11. Отношение к обвиняемому", "11. Relationship to the accused"),
        field("relationLine2", "11. Продолжение строки отношений", "11. Continuation of relationship"),
        field("signature", "Подпись свидетеля", "Witness’s signature", false),
        field("afterSignature", "Дополнительный текст после подписи", "Additional text after the signature", false, true)
      ],
      html: {
        ru: witnessDepartmentProtocolHtml("ru"),
        en: witnessDepartmentProtocolHtml("en")
      }
    },
    {
      id: "witness-protocol-1959-flex-v1",
      version: 1,
      originLang: "ru",
      names: {
        ru: "Протокол допроса свидетеля — бланк 1959, свободная шапка",
        en: "Witness examination record — 1959 form, flexible header"
      },
      descriptions: {
        ru: "Первый лист того же бланка с 11 анкетными пунктами. Должность, орган, ФИО и место допроса вводятся фактическим текстом шапки.",
        en: "First page of the same form with items 1–11. The office, rank, name and place of examination are entered as the original header text."
      },
      fields: [
        field("caseNo", "№ дела в верхнем реквизите", "Case number in the top line", false),
        field("caseYearDigit", "Последняя цифра года в верхнем реквизите", "Last digit of the year in the top line", false),
        field("day", "Число допроса", "Day of examination"),
        field("month", "Месяц допроса", "Month of examination"),
        field("yearDigit", "Последняя цифра года", "Last digit of the year"),
        field("officialLine", "Должность, орган, ФИО и место допроса — строка 1", "Office, rank, name and place of examination — line 1", false),
        field("officialLine2", "Должность, орган, ФИО и место допроса — строка 2", "Office, rank, name and place of examination — line 2", false),
        field("fio", "1. Фамилия, имя и отчество", "1. Surname, first name and patronymic", false),
        field("birthYear", "2. Год рождения", "2. Year of birth"),
        field("birthPlace", "3. Место рождения", "3. Place of birth", false),
        field("birthPlaceLine2", "3. Продолжение строки места рождения", "3. Continuation of place of birth", false),
        field("nationality", "4. Национальность", "4. Nationality"),
        field("party", "5. Партийность", "5. Party affiliation"),
        field("education", "6. Образование", "6. Education"),
        field("educationLine2", "6. Продолжение строки образования", "6. Continuation of education"),
        field("occupationCurrent", "7а. Занятие в настоящее время", "7a. Current occupation"),
        field("occupationAtTime", "7б. Занятие в момент показаний", "7b. Occupation at the time of testimony"),
        field("occupationAtTimeLine2", "7б. Продолжение строки занятия", "7b. Continuation of occupation"),
        field("criminalRecord", "8. Судимость", "8. Criminal record"),
        field("punishment", "8. Мера наказания", "8. Penalty"),
        field("address", "9. Постоянное местожительство", "9. Permanent address", false),
        field("addressLine2", "9. Продолжение адреса", "9. Continuation of address", false),
        field("passport", "10. Паспорт", "10. Passport"),
        field("relation", "11. Отношение к обвиняемому", "11. Relationship to the accused"),
        field("relationLine2", "11. Продолжение строки отношений", "11. Continuation of relationship"),
        field("signature", "Подпись свидетеля", "Witness’s signature", false),
        field("afterSignature", "Дополнительный текст после подписи", "Additional text after the signature", false, true)
      ],
      html: {
        ru: witnessFlexibleProtocolHtml("ru"),
        en: witnessFlexibleProtocolHtml("en")
      }
    },
    {
      id: "witness-continuation-1959-v1",
      version: 1,
      originLang: "ru",
      names: {
        ru: "Протокол свидетеля — продолжение с «Свидетель показал:»",
        en: "Witness record — continuation with “The witness testified:”"
      },
      descriptions: {
        ru: "Лист продолжения: сверху печатная строка «Свидетель показал:», ниже — рукописные показания в одной большой графе. Текст выравнивается по ширине.",
        en: "Continuation sheet: the printed line “The witness testified:” above a single large field for handwritten testimony. Text is justified."
      },
      fields: [
        field("testimony", "Рукописные показания", "Handwritten testimony", true, true)
      ],
      html: {
        ru: witnessContinuationHtml("ru", true),
        en: witnessContinuationHtml("en", true)
      }
    },
    {
      id: "witness-continuation-blank-1959-v1",
      version: 1,
      originLang: "ru",
      names: {
        ru: "Протокол свидетеля — рукописное продолжение",
        en: "Witness record — handwritten continuation"
      },
      descriptions: {
        ru: "Лист продолжения без печатной строки: одна большая графа для рукописных показаний. Текст выравнивается по ширине.",
        en: "Continuation sheet without a printed lead: one large field for handwritten testimony. Text is justified."
      },
      fields: [
        field("testimony", "Рукописные показания", "Handwritten testimony", true, true)
      ],
      html: {
        ru: witnessContinuationHtml("ru", false),
        en: witnessContinuationHtml("en", false)
      }
    },
    {
      id: "expert-interrogation-1959-v1",
      version: 1,
      originLang: "ru",
      names: {
        ru: "Протокол допроса эксперта — первый лист (форма № 3, л. 381)",
        en: "Expert examination record — first page (Form No. 3, folio 381)"
      },
      descriptions: {
        ru: "Первый лист протокола допроса эксперта по типографской форме № 3 (л. 381): дата, должность прокурора-криминалиста, анкета эксперта и подписи. Печатные строки воспроизведены по скану.",
        en: "First page of the expert examination record on printed Form No. 3 (folio 381): date, prosecutor-criminologist’s office, the expert’s questionnaire and signatures. The printed lines follow the scan."
      },
      fields: [
        field("day", "Число допроса", "Day of examination", false),
        field("month", "Месяц допроса", "Month of examination", false),
        field("yearDigit", "Последняя цифра года", "Last digit of the year", false),
        field("prosecutorTitle", "Должность прокурора (вписано вместо зачёркнутого «Следователь»)", "Prosecutor’s title (written over the struck-out “Investigator”)", false),
        field("prosecutorOffice", "Орган прокуратуры (вписано)", "Prosecutor’s office (written)", false),
        field("prosecutorRank", "Классный чин", "Class rank", false),
        field("prosecutorName", "Фамилия прокурора", "Prosecutor’s surname", false),
        field("fio", "1. Фамилия, имя, отчество", "1. Surname, first name and patronymic", false),
        field("birthYear", "2. Год рождения", "2. Year of birth", false),
        field("birthPlace", "3. Место рождения", "3. Place of birth", false),
        field("birthPlaceLine2", "3. Продолжение строки места рождения", "3. Continuation of place of birth", false),
        field("education", "4а. Образование: учебное заведение", "4a. Education: educational institution", false),
        field("educationLine2", "4а. Продолжение строки об образовании", "4a. Continuation of education", false),
        field("specialTraining", "4б. Специальная подготовка или производственная квалификация", "4b. Special training or professional qualification", false),
        field("works", "4в. Труды, сочинения, изобретения, награды", "4c. Works, writings, inventions, awards", false),
        field("experience", "5. Стаж по специальности", "5. Experience in the specialty", false),
        field("position", "6. Занимаемая в настоящее время должность", "6. Current position", false),
        field("party", "7. Партийность", "7. Party affiliation", false),
        field("criminalRecord", "8. Судимость", "8. Criminal record", false),
        field("address", "9. Постоянное местожительство, точный адрес", "9. Permanent residence, exact address", false),
        field("addressLine2", "9. Продолжение адреса", "9. Continuation of address", false),
        field("expertSignature", "Подпись эксперта", "Expert’s signature", false),
        field("investigatorSignature", "Подпись следователя (прокурора)", "Investigator’s (prosecutor’s) signature", false)
      ],
      html: {
        ru: expertInterrogationHtml("ru"),
        en: expertInterrogationHtml("en")
      }
    },
    {
      id: "expert-interrogation-conclusion-1959-v1",
      version: 1,
      originLang: "ru",
      names: {
        ru: "Протокол допроса эксперта — текст заключения (л. 381 об.)",
        en: "Expert examination record — text of the conclusion (folio 381 verso)"
      },
      descriptions: {
        ru: "Оборот л. 381: печатный заголовок «Текст заключения экспертизы*)», печатная сноска и одно большое поле для вопросов и ответов эксперта.",
        en: "Folio 381 verso: the printed heading “Text of the expert conclusion*)”, printed footnote and one large field for the expert’s questions and answers."
      },
      fields: [
        field("conclusionText", "Текст заключения экспертизы", "Text of the expert conclusion", false, true)
      ],
      html: {
        ru: expertConclusionHtml("ru"),
        en: expertConclusionHtml("en")
      }
    },
    {
      id: "expert-interrogation-continuation-1959-v1",
      version: 1,
      originLang: "ru",
      names: {
        ru: "Протокол допроса эксперта — продолжение (л. 382–383)",
        en: "Expert examination record — continuation (folios 382–383)"
      },
      descriptions: {
        ru: "Продолжение на л. 382–383 без печатных строк: одно большое поле для рукописных вопросов и ответов эксперта.",
        en: "Continuation on folios 382–383 without printed lines: one large field for the expert’s handwritten questions and answers."
      },
      fields: [
        field("conclusionText", "Рукописный текст продолжения", "Handwritten continuation text", false, true)
      ],
      html: {
        ru: expertContinuationHtml(),
        en: expertContinuationHtml()
      }
    }
  ];

  function deepFreeze(value) {
    if (!value || typeof value !== "object") return value;
    for (const key of Object.keys(value)) deepFreeze(value[key]);
    return Object.freeze(value);
  }

  const registry = new Map();
  for (const template of templates) {
    deepFreeze(template);
    const id = String(template.id || "");
    const version = Number(template.version);
    if (!id || !Number.isInteger(version) || version < 1) {
      throw new Error("Некорректный идентификатор или версия бланка.");
    }
    let byVersion = registry.get(id);
    if (!byVersion) {
      byVersion = new Map();
      registry.set(id, byVersion);
    }
    if (byVersion.has(version)) {
      throw new Error("Повторяется версия бланка: " + id + " v" + version);
    }
    byVersion.set(version, template);
  }
  Object.freeze(templates);

  function versions(id) {
    const byVersion = registry.get(String(id == null ? "" : id));
    return byVersion ? Array.from(byVersion.keys()).sort((a, b) => a - b) : [];
  }

  function getVersion(id, version) {
    const byVersion = registry.get(String(id == null ? "" : id));
    if (!byVersion) return null;
    const number = typeof version === "string" && version.trim() !== "" ? Number(version) : version;
    if (!Number.isInteger(number) || number < 1) return null;
    return byVersion.get(number) || null;
  }

  function getLatest(id) {
    const all = versions(id);
    return all.length ? getVersion(id, all[all.length - 1]) : null;
  }

  function get(id, version) {
    if (arguments.length < 2) return getLatest(id);
    return getVersion(id, version);
  }

  function list() {
    const out = [];
    for (const id of registry.keys()) {
      const all = versions(id);
      const latest = getVersion(id, all[all.length - 1]);
      if (latest) out.push(latest);
    }
    return out;
  }

  function nameFor(template, lang) {
    if (!template) return "";
    const names = template.names || {};
    return names[lang] || names[template.originLang] || names.ru || template.id || "";
  }

  function descriptionFor(template, lang) {
    if (!template) return "";
    const descriptions = template.descriptions || {};
    return descriptions[lang] || descriptions[template.originLang] || descriptions.ru || "";
  }

  function htmlFor(template, lang) {
    if (!template) return "";
    const html = template.html || {};
    return html[lang] || html[template.originLang] || html.ru || html.en || "";
  }

  function fieldFor(template, fieldId) {
    return template && Array.isArray(template.fields)
      ? template.fields.find((item) => item.id === fieldId) || null
      : null;
  }

  function fieldLabelFor(template, fieldId, lang) {
    const item = fieldFor(template, fieldId);
    if (!item) return fieldId;
    const labels = item.labels || {};
    return labels[lang] || labels[template.originLang] || labels.ru || item.id;
  }

  function fieldIds(template) {
    return template && Array.isArray(template.fields) ? template.fields.map((item) => item.id) : [];
  }

  NS.forms = {
    list,
    get,
    getLatest,
    getVersion,
    versions,
    nameFor,
    descriptionFor,
    htmlFor,
    fieldFor,
    fieldLabelFor,
    fieldIds
  };
})(typeof window !== "undefined" ? window : globalThis);
