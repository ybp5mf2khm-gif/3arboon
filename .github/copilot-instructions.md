# Project Permanent Rules / قواعد المشروع الدائمة

## Arabic / العربية

- الفصل التام للمسارات: المسار `/partner` مخصص حصريًا لأصحاب المشاريع (`OwnerAuthPage` و`DashboardPage`)، والمساران الرئيسي `/` و`/client` مخصصان حصريًا للعملاء. يُمنع منعًا باتًا إعادة توجيه المستخدم تلقائيًا من واجهة العملاء إلى لوحة تحكم أصحاب المشاريع، حتى لو كان البريد الإلكتروني نفسه مستخدمًا في كلا الحسابين.
- قواعد المصادقة والحجز: الحجز متاح فقط للعملاء المسجلين عبر Supabase Auth؛ يُمنع حجز الزوار (Guest Booking). الحد الأدنى لكلمة المرور هو 6 أحرف، ويجب دعم استعادة كلمة المرور.
- قواعد التصميم والواجهة (UI/UX): الالتزام التام بتصميم Fresha العصري، واستخدام أزرار كبسولية مدمجة (`rounded-full`) دون أزرار مستطيلة ضخمة، وتوفير مسافة سفلية كافية (`pb-28` أو `pb-32`) لمنع الشريط السفلي من تغطية المحتوى، وتقييد ارتفاع صور الغلاف بـ`max-h-72 object-cover`، وإبقاء تباين الألوان واضحًا 100% لجميع النصوص وحقول الإدخال في الوضع النهاري (`#FFFFFF`) والوضع الليلي (`#0F1115`).
- قواعد قاعدة البيانات (Supabase): عمود `booking_time` من نوع نصي. يجب تحويله صراحةً بـ`::time` عند أي مقارنة زمنية في SQL.

## English

- Strict route separation: `/partner` is exclusively for project owners (`OwnerAuthPage` and `DashboardPage`), while `/` and `/client` are exclusively for customers. Never automatically redirect a customer-facing interface to the project-owner dashboard, even when the same email address is used.
- Authentication and booking rules: Booking is available only to customers registered through Supabase Auth; Guest Booking is prohibited. The minimum password length is 6 characters, and password recovery must be supported.
- UI/UX rules: Strictly follow the modern Fresha design language, use compact pill-shaped buttons (`rounded-full`) with no oversized rectangular buttons, provide sufficient bottom spacing (`pb-28` or `pb-32`) so the bottom bar never covers content, constrain cover images with `max-h-72 object-cover`, and maintain 100% clear color contrast for every text and input in light mode (`#FFFFFF`) and dark mode (`#0F1115`).
- Supabase database rules: The `booking_time` column is text. Any SQL time comparison must explicitly cast it with `::time`.
